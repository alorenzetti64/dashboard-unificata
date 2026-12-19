// One dedicated HTTPS origin. No database or application logs.
const TEMP = "__Host-du-flow",
  SESSION = "__Host-du-session";
const encoder = new TextEncoder();
const allowed = {
  Calendar: ["calendar.calendarlist.readonly", "calendar.events.readonly"],
  Gmail: ["gmail.readonly"],
  Drive: ["drive.file"],
};
const scope = (value) => "https://www.googleapis.com/auth/" + value;
const base64 = (data) =>
  btoa(String.fromCharCode(...new Uint8Array(data)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const decode = (value) =>
  Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
const random = () => base64(crypto.getRandomValues(new Uint8Array(32)));
const policy = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};
function json(value, status = 200) {
  return Response.json(value, { status, headers: policy });
}
function redirect(path) {
  return new Response(null, {
    status: 303,
    headers: { ...policy, Location: path },
  });
}
function cookie(response, name, value, seconds) {
  if (value.length > 3700) throw Error("cookie");
  response.headers.append(
    "Set-Cookie",
    name +
      "=" +
      value +
      "; Path=/; Secure; HttpOnly; SameSite=" +
      (name === TEMP ? "Lax" : "Strict") +
      "; Max-Age=" +
      Math.max(0, Math.floor(seconds)),
  );
  return response;
}
function protect(env, name, iv) {
  return {
    name: "AES-GCM",
    iv,
    additionalData: encoder.encode(
      JSON.stringify([
        name,
        env.APP_ORIGIN,
        env.GOOGLE_CLIENT_ID,
        env.OWNER_EMAIL,
      ]),
    ),
  };
}
async function seal(env, key, name, body) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    protect(env, name, iv),
    key,
    encoder.encode(JSON.stringify(body)),
  );
  return base64(iv) + "." + base64(data);
}
async function read(req, env, key, name) {
  try {
    const raw = (req.headers.get("Cookie") || "")
      .split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(name + "="));
    if (!raw) return null;
    const [iv, cipher] = raw.slice(name.length + 1).split(".");
    const data = await crypto.subtle.decrypt(
      protect(env, name, decode(iv)),
      key,
      decode(cipher),
    );
    const record = JSON.parse(new TextDecoder().decode(data));
    return record.until > Date.now() ? record : null;
  } catch {
    return null;
  }
}
// Only fixed, public messages leave the Worker. Never log the callback or the provider response.
const problems = {
  C1: "Google ha rifiutato le credenziali dell’app. Verifica che ID e segreto su Cloudflare appartengano allo stesso client Dashboard Cloudflare.",
  C2: "Google ha rifiutato la richiesta di accesso. Controlla la configurazione OAuth del client web.",
  C3: "Il servizio di autorizzazione Google non ha risposto correttamente. Attendi un minuto e riprova.",
  C4: "Non è stato possibile verificare l’account Google. Riprova tra un minuto.",
  C5: "Non è stato possibile salvare la sessione sul dispositivo. Riprova e segnala questo codice se il problema continua.",
};
class LoginIssue extends Error {}
function problemPage(id) {
  return new Response(
    `<!doctype html><html lang="it"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Accesso Google · Dashboard Unificata</title>
    <body bgcolor="#101927" text="#ffffff" link="#ffcf89" vlink="#ffcf89">
    <main><p>Dashboard Unificata</p><h1>Accesso Google · ${id}</h1>
    <p>${problems[id]}</p><p><a href="/">Torna alla dashboard</a></p></main></body></html>`,
    { headers: { ...policy, "Content-Type": "text/html; charset=utf-8" } },
  );
}
async function token(env, params) {
  try {
    return await exchange(env, params);
  } catch (error) {
    if (error instanceof LoginIssue) throw error;
    throw new LoginIssue("C3");
  }
}
async function exchange(env, params) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(12000),
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID.trim(),
      client_secret: env.GOOGLE_CLIENT_SECRET.trim(),
      ...params,
    }),
  });
  if (response.status >= 300 && response.status < 400)
    throw new LoginIssue("C3");
  const result = await response.json();
  if (result.error === "invalid_client" || response.status === 401)
    throw new LoginIssue("C1");
  if (result.error === "invalid_grant") return null;
  if (response.status === 400 || response.status === 403)
    throw new LoginIssue("C2");
  if (!response.ok || !result.access_token || !(Number(result.expires_in) > 0))
    throw Error("google");
  return result;
}
function grant(names) {
  return [...new Set(names)]
    .flatMap((n) => (Object.hasOwn(allowed, n) ? allowed[n] : []))
    .map(scope);
}
async function handle(req, env) {
  const u = new URL(req.url);
  if (req.method === "GET" && u.pathname.startsWith("/auth/problem/")) {
    const id = u.pathname.slice("/auth/problem/".length);
    return Object.hasOwn(problems, id) ? problemPage(id) : redirect("/");
  }
  if (!u.pathname.startsWith("/auth/")) return env.ASSETS.fetch(req);
  if (
    !env.APP_ORIGIN ||
    env.APP_ORIGIN !== u.origin ||
    u.protocol !== "https:" ||
    !env.GOOGLE_CLIENT_ID ||
    !env.GOOGLE_CLIENT_SECRET ||
    !env.OWNER_EMAIL ||
    !env.SESSION_KEY
  )
    return json({ error: "config" }, 503);
  const cb = env.APP_ORIGIN + "/auth/callback";
  const callback = u.pathname === "/auth/callback" && req.method === "GET";
  if (
    !callback &&
    (req.method !== "POST" ||
      req.headers.get("Origin") !== u.origin ||
      req.headers.get("X-Dashboard") !== "1" ||
      req.headers.get("Content-Type") !== "application/json")
  )
    return json({}, 403);
  if (u.pathname === "/auth/logout")
    return cookie(cookie(json({ ok: true }), SESSION, "", 0), TEMP, "", 0);
  const rawKey = decode(env.SESSION_KEY);
  if (rawKey.length !== 32) return json({ error: "config" }, 503);
  const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
  if (u.pathname === "/auth/voice") {
    const input = await req.json();
    if (input.action === "seed") {
      if (typeof input.text !== "string" || input.text.length > 50000)
        return json({}, 400);
      const digest = await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(input.text),
      );
      if (
        Array.from(new Uint8Array(digest), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join("") !==
        "5b2609af81cd85ce53e587ac30964c787b046a544493fad7b10630832ad68c5c"
      )
        return json({}, 403);
    } else if (!(await read(req, env, key, SESSION))) return json({}, 401);
    return env.VOICE.get(env.VOICE.idFromName("profile")).fetch(
      "https://voice.local/",
      { method: "POST", body: JSON.stringify(input) },
    );
  }
  if (u.pathname === "/auth/alerts") {
    if (!(await read(req, env, key, SESSION))) return json({}, 401);
    const data = await req.json();
    if (!/^[a-f0-9-]{36}$/.test(data.device)) return json({}, 400);
    return env.ALERTS.get(env.ALERTS.idFromName(data.device)).fetch(
      "https://alerts.local/",
      { method: "POST", body: JSON.stringify(data) },
    );
  }
  if (u.pathname === "/auth/start") {
    const { services } = await req.json();
    const requested = grant(Array.isArray(services) ? services : []);
    if (!requested.length) return json({}, 400);
    const state = random(),
      verifier = random();
    const challenge = base64(
      await crypto.subtle.digest("SHA-256", encoder.encode(verifier)),
    );
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID.trim(),
      response_type: "code",
      redirect_uri: cb,
      scope: ["openid", "email", ...requested].join(" "),
      access_type: "offline",
      prompt: "consent select_account",
      include_granted_scopes: "false",
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    });
    const flow = await seal(env, key, TEMP, {
      state,
      verifier,
      requested,
      until: Date.now() + 600000,
    });
    return cookie(
      json({ url: "https://accounts.google.com/o/oauth2/v2/auth?" + params }),
      TEMP,
      flow,
      600,
    );
  }
  if (callback) {
    const fail = (reason) => cookie(redirect("/#auth-" + reason), TEMP, "", 0);
    const flow = await read(req, env, key, TEMP);
    if (!flow || flow.state !== u.searchParams.get("state"))
      return redirect("/#auth-state");
    const code = u.searchParams.get("code");
    if (!code) return fail("cancel");
    const result = await token(env, {
      code,
      code_verifier: flow.verifier,
      redirect_uri: cb,
      grant_type: "authorization_code",
    });
    if (!result?.refresh_token) return fail("grant");
    let identity;
    try {
      const profile = await fetch(
        "https://openidconnect.googleapis.com/v1/userinfo",
        {
          headers: { Authorization: "Bearer " + result.access_token },
          redirect: "manual",
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!profile.ok) throw new LoginIssue("C4");
      identity = await profile.json();
    } catch {
      throw new LoginIssue("C4");
    }
    if (
      identity.email_verified !== true ||
      identity.email?.toLowerCase() !== env.OWNER_EMAIL.trim().toLowerCase()
    )
      return fail("owner");
    const returned = (result.scope || "").split(" ");
    const granted = flow.requested.filter((s) => returned.includes(s));
    if (
      !granted.length ||
      !Object.values(allowed).some((group) =>
        group.every((s) => granted.includes(scope(s))),
      )
    )
      return fail("grant");
    const seconds = Math.min(
      180 * 86400,
      Number(result.refresh_token_expires_in) || Infinity,
    );
    const session = await seal(env, key, SESSION, {
      refresh: result.refresh_token,
      granted,
      until: Date.now() + seconds * 1000,
    });
    return cookie(
      cookie(redirect("/#auth-ok"), TEMP, "", 0),
      SESSION,
      session,
      seconds,
    );
  }
  if (u.pathname === "/auth/session") {
    const session = await read(req, env, key, SESSION);
    if (!session) return json({}, 401);
    const result = await token(env, {
      refresh_token: session.refresh,
      grant_type: "refresh_token",
    });
    if (!result) return cookie(json({}, 401), SESSION, "", 0);
    const granted = session.granted.filter(
      (s) => !result.scope || result.scope.split(" ").includes(s),
    );
    const response = json({
      token: result.access_token,
      expires: Number(result.expires_in),
      granted,
      until: session.until,
    });
    if (result.refresh_token) {
      session.refresh = result.refresh_token;
      cookie(
        response,
        SESSION,
        await seal(env, key, SESSION, session),
        (session.until - Date.now()) / 1000,
      );
    }
    return response;
  }
  return json({}, 404);
}
export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch (error) {
      const id = error instanceof LoginIssue ? error.message : "C5";
      return new URL(req.url).pathname === "/auth/callback"
        ? cookie(redirect("/auth/problem/" + id), TEMP, "", 0)
        : json({ error: "temporary" }, 503);
    }
  },
};

// One schedule per installation. No Google token, event title or document.
export class DeadlineAlerts {
  constructor(state, env) {
    this.db = state.storage;
    this.origin = env.APP_ORIGIN;
  }
  async fetch(req) {
    const { action, endpoint, times } = await req.json();
    if (action === "off") {
      await this.db.deleteAlarm();
      await this.db.delete("plan");
      return json({ ok: true });
    }
    let pair = await this.db.get("pair");
    if (!pair) {
      const keys = await crypto.subtle.generateKey(
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["sign", "verify"],
      );
      pair = {
        publicKey: base64(await crypto.subtle.exportKey("raw", keys.publicKey)),
        privateKey: await crypto.subtle.exportKey("jwk", keys.privateKey),
      };
      await this.db.put("pair", pair);
    }
    if (action === "key") return json({ key: pair.publicKey });
    const url = new URL(endpoint);
    if (
      !/^https:\/\/(?:[a-z0-9-]+\.)*(?:push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(
        url.origin,
      ) &&
      url.origin !== "https://fcm.googleapis.com"
    )
      return json({}, 400);
    if (url.username || url.password || endpoint.length > 4096)
      return json({}, 400);
    if (action === "test") {
      const res = await this.send(endpoint, pair);
      return json({ ok: res.ok }, res.ok ? 200 : 502);
    }
    if (
      action !== "plan" ||
      !Array.isArray(times) ||
      times.length > 180 ||
      !times.every(Number.isSafeInteger)
    )
      return json({}, 400);
    const slots = [...new Set(times)]
      .filter((t) => t > Date.now() && t < Date.now() + 47 * 86400000)
      .sort((a, b) => a - b);
    await this.db.put("plan", { endpoint, slots });
    if (slots.length) await this.db.setAlarm(slots[0]);
    else await this.db.deleteAlarm();
    return json({ count: slots.length });
  }
  async send(endpoint, pair) {
    const pack = (obj) => base64(encoder.encode(JSON.stringify(obj)));
    const input =
      pack({ typ: "JWT", alg: "ES256" }) +
      "." +
      pack({
        aud: new URL(endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + 3600,
        sub: this.origin,
      });
    const key = await crypto.subtle.importKey(
      "jwk",
      pair.privateKey,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"],
    );
    const sig = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      encoder.encode(input),
    );
    return fetch(endpoint, {
      method: "POST",
      redirect: "error",
      headers: {
        TTL: "3600",
        Authorization:
          "vapid t=" + input + "." + base64(sig) + ", k=" + pair.publicKey,
      },
      body: new Uint8Array(0),
    });
  }
  async alarm() {
    const plan = await this.db.get("plan");
    if (!plan?.slots.length) return;
    const now = Date.now();
    if (plan.slots[0] <= now + 1000) {
      try {
        const res = await this.send(plan.endpoint, await this.db.get("pair"));
        if ([404, 410].includes(res.status)) {
          await this.db.delete("plan");
          return;
        }
        if (!res.ok) throw Error();
      } catch {
        if (now - plan.slots[0] < 1800000) {
          await this.db.setAlarm(now + 300000);
          return;
        }
      }
      plan.slots = plan.slots.filter((t) => t > now + 1000);
      await this.db.put("plan", plan);
    }
    if (plan.slots.length) await this.db.setAlarm(plan.slots[0]);
  }
}

export class VoiceStore {
  constructor(ctx) {
    this.ctx = ctx;
  }
  async fetch(req) {
    const { action, text, version } = await req.json();
    return this.ctx.blockConcurrencyWhile(async () => {
      const db = this.ctx.storage;
      const current = await db.get("profile");
      if (action === "seed") {
        if (!current)
          await db.put("profile", { original: text, text, version: 1 });
        return json({ ready: true });
      }
      if (!current) return json({}, 503);
      if (action === "read") return json(current);
      if (
        action !== "save" ||
        typeof text !== "string" ||
        !text.trim() ||
        text.length > 50000
      )
        return json({}, 400);
      if (version !== current.version) return json({}, 409);
      const next = {
        original: current.original,
        text,
        previous: current.text,
        version: version + 1,
      };
      await db.put("profile", next);
      return json(next);
    });
  }
}
