// 闪念清单 (FlashList) 离线优先 Service Worker
const CACHE_NAME = 'flashlist-pwa-v2.0.1';
const PRECACHE_URLS = ['./', './index.html', './app-icon.png', './manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // 只处理 http/https GET 请求，且跳过 Supabase API / Realtime 请求
  if (
    request.method !== 'GET' ||
    (!request.url.startsWith('http://') && !request.url.startsWith('https://')) ||
    request.url.includes('supabase.co')
  ) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, responseClone);
          });
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const rootFallback = (await caches.match('./')) || (await caches.match('./index.html'));
          if (rootFallback) return rootFallback;
        }
        return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
      })
  );
});
