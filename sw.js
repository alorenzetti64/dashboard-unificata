// Only static public files from the build. Never cache OAuth or Google requests.
const home = self.registration.scope
const prefix = 'dashboard:' + home + ':'
const cacheName = prefix + 'b8893249-ee87-436c-b467-689f2fe64841'
const assets = [["./","icon.svg","suite.webp","casa.webp","icon-192.png","icon-512.png","manifest.webmanifest","_next/static/chunks/4bd1b696-1cc0061d8db089f3.js","_next/static/chunks/512-71f491af00c8f730.js","_next/static/chunks/619.2ef564a78046a343.js","_next/static/chunks/794-1483a16fea5395f4.js","_next/static/chunks/9b0008ae.6e2fa3a87e0e99ca.js","_next/static/chunks/framework-ea4f97ca039bd777.js","_next/static/chunks/main-8bf3a2372037b10d.js","_next/static/chunks/main-app-42995a11db78a2f7.js","_next/static/chunks/polyfills-42372ed130431b0a.js","_next/static/chunks/webpack-9fc06dc1fc71a1f2.js","_next/static/css/acca1a57c1780d54.css","_next/static/gi-TEGj38tzJwrX9v8D_n/_buildManifest.js","_next/static/gi-TEGj38tzJwrX9v8D_n/_ssgManifest.js","_next/static/media/manrope-cyrillic-ext-wght-normal.d4955eca.woff2","_next/static/media/manrope-cyrillic-wght-normal.f8afd6a9.woff2","_next/static/media/manrope-greek-wght-normal.ebb9a43e.woff2","_next/static/media/manrope-latin-ext-wght-normal.0f19eb8b.woff2","_next/static/media/manrope-latin-wght-normal.675812cc.woff2","_next/static/media/manrope-vietnamese-wght-normal.17680625.woff2","_next/static/chunks/app/layout-38d51d0431f5fe7d.js","_next/static/chunks/app/page-d128c86463965e03.js","_next/static/chunks/app/_global-error/page-aba28f88d5781771.js","_next/static/chunks/app/_not-found/page-ceac2acca893207a.js","_next/static/chunks/next/dist/client/components/builtin/app-error-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/forbidden-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/global-error-4f45fa5b0988e076.js","_next/static/chunks/next/dist/client/components/builtin/not-found-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/unauthorized-aba28f88d5781771.js"]].flat().map(path => new URL(path, home).href)

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName)
  await cache.addAll(assets.map(url => new Request(url, {cache: 'reload'})))
  await self.skipWaiting()
})()))

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
  }
  await self.clients.claim()
})()))

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET' || req.headers.has('authorization')) return
  const url = new URL(req.url)
  if (req.mode === 'navigate' && url.origin + url.pathname === home) {
    event.respondWith((async () => {
      try {
        const response = await fetch(req, {cache: 'no-store'})
        if (response.status < 500) return response
        return (await caches.match(home, {cacheName})) || response
      } catch (error) {
        const cached = await caches.match(home, {cacheName})
        if (cached) return cached
        throw error
      }
    })())
    return
  }
  if (assets.includes(req.url) && req.url !== home) {
    event.respondWith(caches.match(req, {cacheName}).then(hit => hit || fetch(req)))
  }
})
