// Basic Service Worker for PWA installation and offline capability
const CACHE_NAME = 'islamic-dashboard-cache-v2';
// Same-origin shell only, resolved relative to this worker's scope so the
// precache also works when the page is served from a subpath (e.g. GitHub
// Pages project sites). Cross-origin resources (Tailwind CDN script and the
// islamicfinder iframes) are deliberately not precached: one failed
// cross-origin fetch must never void the whole shell cache.
const urlsToCache = [
  './',
  './index.html',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(urlsToCache.map((url) => cache.add(url))))
      .then((results) => {
        results.forEach((result, index) => {
          if (result.status === 'rejected') {
            console.error('Failed to cache:', urlsToCache[index], result.reason);
          }
        });
      })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  const isNavigation = request.mode === 'navigate';
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      if (!isNavigation) {
        const cached = await cache.match(request);
        if (cached) return cached;
      }
      try {
        const response = await fetch(request);
        if (response.ok && url.origin === self.location.origin) {
          // Caching must never break a successful network response: e.g.
          // Cache.put rejects responses with `Vary: *`.
          try {
            await cache.put(request, response.clone());
          } catch (putErr) {
            console.error('Failed to cache response:', request.url, putErr);
          }
        }
        return response;
      } catch (err) {
        const cached = await cache.match(request);
        if (cached) return cached;
        if (isNavigation && request.destination === 'document') {
          const shell = await cache.match('./index.html');
          if (shell) return shell;
        }
        throw err;
      }
    })()
  );
});
