/* Offline app-shell cache. Install/update while online first. */
const CACHE_NAME = 'ledger-shell-v2';
const SHELL_URLS = ['./', './index.html'];
const CDN_URLS = [
  'https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js',
  'https://www.gstatic.com/firebasejs/8.10.1/firebase-database.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
  'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js'
];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try { await cache.addAll(SHELL_URLS); } catch (_) {}
    self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => (k.startsWith('ledger-shell-') || k.startsWith('alqadir-ledger-shell-')) && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    /* Network-first: online ho to hamesha naya index.html milay; offline ho to cache se. */
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const cachedNow = await cache.match(req);
        const netPromise = fetch(req);
        const response = cachedNow
          ? await Promise.race([netPromise, new Promise((_, rej) => setTimeout(() => rej(new Error('slow network')), 4000))])
          : await netPromise;
        if (response && response.ok) cache.put(req, response.clone()).catch(() => {});
        return response;
      } catch (err) {
        const cached = await cache.match(req);
        if (cached) return cached;
        const shell = await cache.match('./index.html') || await cache.match('./');
        if (shell && (req.mode === 'navigate' || req.destination === 'document')) return shell;
        throw err;
      }
    })());
    return;
  }
  if (CDN_URLS.includes(req.url) || req.destination === 'script') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req);
      if (cached) return cached;
      const response = await fetch(req);
      if (response && (response.ok || response.type === 'opaque')) cache.put(req, response.clone()).catch(() => {});
      return response;
    })());
  }
});
