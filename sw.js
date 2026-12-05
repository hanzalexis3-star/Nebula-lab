// Nebula Cube Lab — offline support. Saves the app the first time it opens,
// then serves it from the tablet even without internet.
const CACHE = 'nebula-cube-lab-v1';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Serve from the saved copy first (instant + offline), refresh it in the background when online.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !/^https?:/.test(req.url)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    const fresh = fetch(req).then(async res => {
      if (res && (res.ok || res.type === 'opaque')) {
        if (hit && req.mode === 'navigate' && res.ok) {
          const [a, b] = await Promise.all([hit.clone().text(), res.clone().text()]);
          if (a !== b) (await self.clients.matchAll()).forEach(c => c.postMessage('updated'));
        }
        await cache.put(req, res.clone());
      }
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(fresh); return hit; }
    const res = await fresh;
    if (res) return res;
    if (req.mode === 'navigate') {
      const shell = await cache.match('./index.html') || await cache.match('./');
      if (shell) return shell;
    }
    return new Response('', { status: 504, statusText: 'Offline' });
  })());
});
