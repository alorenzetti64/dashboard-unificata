// The export script inserts only public, static files.
const prefix='dashboard:'+self.registration.scope+':'
const cacheName=prefix+'20a5903c-083b-4bdd-a752-0dfa4930f31a'
const assets=[["./","icon.svg","suite.webp","casa.webp","icon-192.png","icon-512.png","manifest.webmanifest","_next/static/chunks/4bd1b696-1cc0061d8db089f3.js","_next/static/chunks/512-71f491af00c8f730.js","_next/static/chunks/619.2ef564a78046a343.js","_next/static/chunks/794-914221007bc51ce8.js","_next/static/chunks/9b0008ae.6e2fa3a87e0e99ca.js","_next/static/chunks/framework-ea4f97ca039bd777.js","_next/static/chunks/main-app-42995a11db78a2f7.js","_next/static/chunks/main-c3f1e34b8398372a.js","_next/static/chunks/polyfills-42372ed130431b0a.js","_next/static/chunks/webpack-69c9961f553086e0.js","_next/static/css/7c77f811fe080dce.css","_next/static/media/manrope-cyrillic-ext-wght-normal.d4955eca.woff2","_next/static/media/manrope-cyrillic-wght-normal.f8afd6a9.woff2","_next/static/media/manrope-greek-wght-normal.ebb9a43e.woff2","_next/static/media/manrope-latin-ext-wght-normal.0f19eb8b.woff2","_next/static/media/manrope-latin-wght-normal.675812cc.woff2","_next/static/media/manrope-vietnamese-wght-normal.17680625.woff2","_next/static/z64Kp08e7gopRQCahW5Je/_buildManifest.js","_next/static/z64Kp08e7gopRQCahW5Je/_ssgManifest.js","_next/static/chunks/app/layout-38d51d0431f5fe7d.js","_next/static/chunks/app/page-7edcc1ebfc97fb0f.js","_next/static/chunks/app/_global-error/page-aba28f88d5781771.js","_next/static/chunks/app/_not-found/page-ceac2acca893207a.js","_next/static/chunks/next/dist/client/components/builtin/app-error-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/forbidden-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/global-error-4f45fa5b0988e076.js","_next/static/chunks/next/dist/client/components/builtin/not-found-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/unauthorized-aba28f88d5781771.js"]].flat().map(path=>new URL(path,self.registration.scope).href)
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets))))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||!assets.includes(req.url)||req.headers.has('authorization'))return
 event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(req))||fetch(req)))
})
