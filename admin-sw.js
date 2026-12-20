/* PingMe admin service worker: network-first, caches only the admin page shell + icons.
   Never caches API calls, Supabase, Worker or any cross-origin request (no stale customer data). */
const CACHE='pingme-admin-signal-v3';
const SHELL=['/admin.html','/manifest.webmanifest','/assets/admin-signal-192.png','/assets/admin-signal-512.png','/assets/ping-signal.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('pingme-admin-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin)return;
  if(!SHELL.includes(u.pathname))return;
  e.respondWith(fetch(r,{cache:"reload"}).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(r,copy)).catch(()=>{});return res}).catch(()=>caches.match(r)));
});
