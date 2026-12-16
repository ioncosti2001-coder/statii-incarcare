// Service worker: app shell + data are NETWORK-FIRST (always fresh when online), cache is only an offline fallback.
const V = 'si-202612161716';
const SHELL = ['./', 'index.html', 'app.js', 'app.css', 'config.js', 'manifest.webmanifest', 'vendor/markerclusterer.min.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => {
  // precache bypassing the HTTP cache so the fallback copy is current
  e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => fetch(new Request(u, {cache: 'reload'})).then(r => r.ok && c.put(u, r)).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    const hadOld = ks.some(k => k !== V);           // an older version was installed before
    await Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)));
    await self.clients.claim();
    if (hadOld) {                                     // old pages were served from the old cache: reload them onto the fresh version
      const cs = await self.clients.matchAll({type: 'window'});
      for (const c of cs) { try { await c.navigate(c.url); } catch (err) {} }
    }
  })());
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      // 'no-cache' revalidates with the server (ETag) so a stale HTTP-cache copy is never reused
      const r = await fetch(e.request, {cache: 'no-cache'});
      if (r && r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)).catch(() => {}); }
      return r;
    } catch (err) {
      const hit = await caches.match(e.request, {ignoreSearch: true});
      if (hit) return hit;
      if (e.request.mode === 'navigate') { const idx = await caches.match('index.html') || await caches.match('./'); if (idx) return idx; }
      throw err;
    }
  })());
});
