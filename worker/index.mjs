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
  return new Response(`<!doctype html><html lang="it"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Accesso Google · Dashboard Unificata</title>
    <body bgcolor="#101927" text="#ffffff" link="#ffcf89" vlink="#ffcf89">
    <main><p>Dashboard Unificata</p><h1>Accesso Google · ${id}</h1>
    <p>${problems[id]}</p><p><a href="/">Torna alla dashboard</a></p></main></body></html>`,
    {headers:{...policy, "Content-Type":"text/html; charset=utf-8"}});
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
  if (response.status >= 300 && response.status < 400) throw new LoginIssue("C3");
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
