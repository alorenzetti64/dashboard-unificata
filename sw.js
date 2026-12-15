// The export script inserts only public, static files.
const prefix='dashboard:'+self.registration.scope+':'
const cacheName=prefix+'c13dd1a6-8268-4ffd-aade-5cae25a9e6e8'
const assets=[["./","icon.svg","icon-192.png","icon-512.png","manifest.webmanifest","_next/static/chunks/4bd1b696-1cc0061d8db089f3.js","_next/static/chunks/619.2ef564a78046a343.js","_next/static/chunks/794-1483a16fea5395f4.js","_next/static/chunks/9b0008ae.6e2fa3a87e0e99ca.js","_next/static/chunks/framework-ea4f97ca039bd777.js","_next/static/chunks/main-8bf3a2372037b10d.js","_next/static/chunks/main-app-42995a11db78a2f7.js","_next/static/chunks/polyfills-42372ed130431b0a.js","_next/static/chunks/webpack-7574a9cfdbec080b.js","_next/static/css/80c3ac3357ecdd60.css","_next/static/tdupEqzroI62iYO2WldgF/_buildManifest.js","_next/static/tdupEqzroI62iYO2WldgF/_ssgManifest.js","_next/static/chunks/app/layout-52132296503bcd89.js","_next/static/chunks/app/page-03f9e0e5a4a7be28.js","_next/static/chunks/app/_global-error/page-aba28f88d5781771.js","_next/static/chunks/app/_not-found/page-ceac2acca893207a.js","_next/static/chunks/next/dist/client/components/builtin/app-error-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/forbidden-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/global-error-4f45fa5b0988e076.js","_next/static/chunks/next/dist/client/components/builtin/not-found-aba28f88d5781771.js","_next/static/chunks/next/dist/client/components/builtin/unauthorized-aba28f88d5781771.js"]].flat().map(path=>new URL(path,self.registration.scope).href)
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
