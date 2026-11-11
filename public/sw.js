const CACHE_NAME = 'paysyncos-pwa-vault-v1';

const PRECACHE_ROUTES = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/app/pos',
  '/app/dashboard',
  '/app/dashboard/inventory',
  '/app/dashboard/shifts',
  '/app/dashboard/campaigns',
  '/app/dashboard/ai-sentinel',
  '/app/dashboard/branches',
  '/app/dashboard/settings/hardware'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        PRECACHE_ROUTES.map((url) =>
          fetch(url, { cache: 'reload' })
            .then((response) => {
              if (response && response.ok) {
                return cache.put(url, response);
              }
            })
            .catch(() => {})
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME) {
              return caches.delete(cacheName);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

/**
 * Stale-While-Revalidate strategy for UI assets (JS, CSS, HTML routes for /app/pos & /app/dashboard/*,
 * Lucide icons, and Google Fonts) so the POS workspace loads seamlessly while offline.
 */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Bypass API mutations & socket.io polling so IndexedDB outbox handles API failures directly
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) {
    return;
  }

  // Navigation requests (/app/pos, /app/dashboard/*): Stale-While-Revalidate with index.html fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cachedPage = (await cache.match(request)) || (await cache.match('/index.html')) || (await cache.match('/'));
        const networkFetch = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
              cache.put('/index.html', networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => cachedPage);

        return cachedPage || networkFetch;
      })
    );
    return;
  }

  // Static bundles (JS, CSS, Fonts, SVG/PNG icons): Stale-While-Revalidate
  const isStaticAsset =
    url.origin === self.location.origin ||
    url.hostname.includes('fonts.googleapis.com') ||
    url.hostname.includes('fonts.gstatic.com');

  if (isStaticAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(request);
        const networkFetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => cachedResponse);

        return cachedResponse || networkFetchPromise;
      })
    );
  }
});
