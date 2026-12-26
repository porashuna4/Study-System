/* Agents: always the newest page when there is internet, the last one when there is none. Only for this folder. */
const C = 'agents-2', KEEP = ['./', 'index.html', 'app.js', 'store.js', 'core.js', 'jobs.js', 'native.js', 'office.js', 'worker.html', 'worker.js', 'style.css', 'qrcode.mjs', 'box.html', 'manifest.webmanifest', 'icon180.png', 'icon512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => Promise.all(KEEP.map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => {}))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('agents-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const r = e.request, u = new URL(r.url), base = new URL('./', self.registration.scope); if (r.method !== 'GET' || !u.href.startsWith(base.href)) return;
  const key = u.origin + u.pathname;
  e.respondWith((async () => { const c = await caches.open(C), old = await c.match(key); const net = fetch(r.mode === 'navigate' ? key : r, { cache: 'no-cache' }).then(async x => { if (x.ok) await c.put(key, x.clone()); return x; });
    if (!old) return net; e.waitUntil(net.catch(() => {})); return Promise.race([net.then(x => x.ok ? x : old, () => old), new Promise(z => setTimeout(() => z(old), 3500))]); })()); });
