// Only static public files from the build. Never cache OAuth or Google requests.
const home = self.registration.scope
const prefix = 'dashboard:' + home + ':'
const cacheName = prefix + 'c9232360-dc2f-4986-a75d-db978b37d79c'
const assets = [["./","icon.svg","sir.webp","casa.webp","icon-192.png","icon-512.png","manifest.webmanifest","_next/static/V0C-c68AYQAgT9Y_U43xB/_buildManifest.js","_next/static/V0C-c68AYQAgT9Y_U43xB/_ssgManifest.js","_next/static/chunks/4bd1b696-1cc0061d8db089f3.js","_next/static/chunks/619.2ef564a78046a343.js","_next/static/chunks/769-106f9ab3b895793f.js","_next/static/chunks/794-914221007bc51ce8.js","_next/static/chunks/9b0008ae.cdcf2f287463026f.js","_next/static/chunks/framework-ea4f97ca039bd777.js","_next/static/chunks/main-app-ecd626fa1777f843.js","_next/static/chunks/main-c3f1e34b8398372a.js","_next/static/chunks/polyfills-42372ed130431b0a.js","_next/static/chunks/webpack-2f2deb4e6fe9572e.js","_next/static/css/2cd393f916051b15.css","_next/static/media/manrope-cyrillic-ext-wght-normal.d4955eca.woff2","_next/static/media/manrope-cyrillic-wght-normal.f8afd6a9.woff2","_next/static/media/manrope-greek-wght-normal.ebb9a43e.woff2","_next/static/media/manrope-latin-ext-wght-normal.0f19eb8b.woff2","_next/static/media/manrope-latin-wght-normal.675812cc.woff2","_next/static/media/manrope-vietnamese-wght-normal.17680625.woff2","_next/static/chunks/app/layout-8b653a9ef27a6b20.js","_next/static/chunks/app/page-b57a3a81c248d7a1.js","_next/static/chunks/app/_global-error/page-aba28f88d5781771.js","_next/static/chunks/app/_not-found/page-a01511cd316c2494.js","_next/static/chunks/next/dist/client/components/builtin/app-error-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/forbidden-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/global-error-2de1bc463cac6bc5.js","_next/static/chunks/next/dist/client/components/builtin/not-found-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/unauthorized-aba28f88d5781771.js"]].flat().map(path => new URL(path, home).href)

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

self.addEventListener('push',event=>event.waitUntil(self.registration.showNotification('Scadenziario',{body:'Apri la Dashboard per controllare le scadenze.',icon:'/icon-192.png',tag:'scadenze'})))
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(clients.openWindow('/#scadenze'))})
