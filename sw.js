/* The System on the iPad: always the newest page when there is internet, the last one when there is none. */
const C='system-1',HOME=new URL('./',self.registration.scope).href;
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.add(new Request(HOME,{cache:'reload'}))).catch(()=>{}))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||/(version|update)\.json$/.test(u.pathname))return;
 if(r.mode==='navigate'||u.href.split(/[?#]/)[0]===HOME)e.respondWith((async()=>{const c=await caches.open(C),old=await c.match(HOME);
  const net=fetch(HOME,{cache:'no-cache',credentials:'same-origin'}).then(async x=>{if(x.ok)await c.put(HOME,x.clone());return x});
  if(!old)return net;e.waitUntil(net.catch(()=>{}));return Promise.race([net.then(x=>x.ok?x:old,()=>old),new Promise(z=>setTimeout(()=>z(old),4000))])})());
 else e.respondWith(caches.open(C).then(async c=>{const o=await c.match(r);if(o)return o;const x=await fetch(r);if(x.ok)c.put(r,x.clone());return x}))});
