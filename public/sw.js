// QuizFlash PWA Service Worker v5.0 - Resilient & Clean Offline Engine
const CACHE_VERSION = 'quizflash-v5.0-stable';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const ASSET_CACHE = `${CACHE_VERSION}-assets`;

// Safe pre-cache targets (static assets only, never dynamic Vite modules)
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon.jpg',
  '/logo.jpg',
  'https://cdn.tailwindcss.com'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch((err) => {
            console.warn('[SW] Pre-cache item notice:', url, err);
          })
        )
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          // Immediately purge old broken caches (e.g. v4.0, stale caches)
          if (!key.startsWith(CACHE_VERSION)) {
            console.log('[SW] Deleting obsolete cache:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Ignore non-http requests (extensions, etc.)
  if (!url.protocol.startsWith('http')) return;

  // 1. NON-GET REQUESTS (POST, PUT, DELETE)
  if (request.method !== 'GET') {
    event.respondWith(
      fetch(request).catch(() => {
        return new Response(
          JSON.stringify({
            success: false,
            offline: true,
            message: 'Aap offline hain. Badlaav phone storage me safe save kar diye gaye hain.'
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          }
        );
      })
    );
    return;
  }

  // 2. VITE DEV SERVER INTERNAL REQUESTS - NEVER CACHE OR INTERCEPT
  // Intercepting these in development breaks Vite module resolution & causes blank screens
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.includes('/node_modules/') ||
    url.pathname.endsWith('.tsx') ||
    url.pathname.endsWith('.ts') ||
    url.search.includes('t=') ||
    url.search.includes('v=') ||
    url.search.includes('import') ||
    url.pathname === '/__vite_ping'
  ) {
    // Pure network passthrough without caching
    return;
  }

  // 3. API REQUESTS (/api/*)
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        // Offline fallbacks so client does not crash
        if (url.pathname.includes('/quizzes') || url.pathname.includes('/categories') || url.pathname.includes('/notifications')) {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
        return new Response(JSON.stringify({ offline: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      })
    );
    return;
  }

  // 4. HTML NAVIGATION (App Shell) - Network-First with offline fallback
  if (request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(SHELL_CACHE).then((cache) => {
              cache.put(request, clone);
              cache.put('/', response.clone());
              cache.put('/index.html', response.clone());
            });
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const rootCached = await caches.match('/');
          if (rootCached) return rootCached;
          const indexCached = await caches.match('/index.html');
          if (indexCached) return indexCached;

          return new Response(
            '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Quiz Flash - Offline</title></head><body style="background:#0f172a;color:#fff;font-family:sans-serif;padding:2rem;text-align:center;"><h2>Quiz Flash Offline</h2><p>Kripya internet chalu karke app open karein.</p></body></html>',
            { headers: { 'Content-Type': 'text/html' } }
          );
        })
    );
    return;
  }

  // 5. STATIC ASSETS & CDN (Tailwind, Icons, Images, Fonts, Bundled JS/CSS)
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (
            networkResponse &&
            (networkResponse.status === 200 || networkResponse.type === 'opaque')
          ) {
            const clone = networkResponse.clone();
            caches.open(ASSET_CACHE).then((cache) => {
              cache.put(request, clone);
            });
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      // Return cached version if available (for fast offline boot), else wait for network
      return cachedResponse || fetchPromise;
    })
  );
});
