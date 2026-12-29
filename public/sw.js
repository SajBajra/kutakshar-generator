const CACHE = 'kutakshar-v2';
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const shell = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
    await cache.addAll(shell);
    try {
      const html = await (await fetch('./')).text();
      const assets = [...html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)].map((m) => `./${m[1]}`);
      await cache.addAll([...new Set(assets)]);
      const jsAsset = assets.find((asset) => asset.endsWith('.js'));
      if (jsAsset) {
        const js = await (await fetch(jsAsset)).text();
        const nested = [...js.matchAll(/assets\/[A-Za-z0-9_.-]+\.(?:woff2|png|css|js)/g)].map((m) => `./${m[0]}`);
        await cache.addAll([...new Set(nested)]);
      }
    } catch {}
  })());
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).then((response) => {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(event.request, copy));
    return response;
  }).catch(() => caches.match(event.request, { ignoreSearch: true })));
});
