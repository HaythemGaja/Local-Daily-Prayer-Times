// Basic Service Worker for PWA installation and offline capability
const CACHE_NAME = 'islamic-dashboard-cache-v1';
const urlsToCache = [
  '/',
  '/index.html',
  '/manifest.json',
  'https://cdn.tailwindcss.com'
  // Note: We cannot cache the content of the external iframes (islamicfinder.org)
];

self.addEventListener('install', (event) => {
  // Perform install steps
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Opened cache');
        // Cache core shell files
        return cache.addAll(urlsToCache).catch(err => {
            console.error('Failed to cache resources:', err);
        });
      })
  );
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request)
      .then((response) => {
        // Cache hit - return response
        if (response) {
          return response;
        }
        // No cache hit - fetch from network
        return fetch(event.request);
      }
    )
  );
});
