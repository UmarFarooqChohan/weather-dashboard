/* Advanced Service Worker for Weather Dashboard
 * - Caches static assets (HTML, CSS, JS, Chart.js CDN)
 * - Caches OpenWeatherMap API responses (network-first with cache fallback)
 * - Stale-while-revalidate for static assets
 */

const CACHE_STATIC = 'weather-static-v1.0.0';
const CACHE_RUNTIME = 'weather-runtime-v1.0.0';

// Add/adjust paths if your files live in subfolders
const STATIC_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './script.js',
  // CDN dependencies
  'https://cdn.jsdelivr.net/npm/chart.js',
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_STATIC).then(cache => cache.addAll(STATIC_ASSETS))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.map(key => {
          if (![CACHE_STATIC, CACHE_RUNTIME].includes(key)) {
            return caches.delete(key);
          }
        })
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle GET
  if (request.method !== 'GET') return;

  // Handle OpenWeatherMap API with network-first strategy
  if (url.hostname.includes('api.openweathermap.org')) {
    event.respondWith(networkFirst(request));
    return;
  }

  // For same-origin and known static assets (including CDN), use cache-first with SWR
  if (isStaticAsset(url)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // Default: try network, fall back to cache
  event.respondWith(networkFirst(request));
});

function isStaticAsset(url) {
  // Same-origin static or explicit CDN dependencies
  const sameOrigin = url.origin === self.location.origin;
  const isCdn = url.href.startsWith('https://cdn.jsdelivr.net/npm/chart.js');
  return sameOrigin || isCdn;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_STATIC);
  const cached = await cache.match(request, { ignoreSearch: true });
  const fetchPromise = fetch(request).then(resp => {
    // Cache opaque or OK responses
    if (resp && (resp.ok || resp.type === 'opaque')) cache.put(request, resp.clone());
    return resp;
  }).catch(() => cached);
  return cached || fetchPromise;
}

async function networkFirst(request) {
  const runtime = await caches.open(CACHE_RUNTIME);
  try {
    const fresh = await fetch(request);
    if (fresh && (fresh.ok || fresh.type === 'opaque')) {
      runtime.put(request, fresh.clone());
    }
    return fresh;
  } catch (err) {
    const cached = await runtime.match(request);
    if (cached) return cached;
    // If navigating and offline, return cached index.html as fallback
    if (request.mode === 'navigate') {
      const cache = await caches.open(CACHE_STATIC);
      const fallback = await cache.match('./index.html');
      if (fallback) return fallback;
    }
    throw err;
  }
}
