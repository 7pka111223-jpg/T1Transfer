// Offline functionality
const CACHE_NAME = 't1-app-cache-v2';

// Cache essential brand assets during installation
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll([
        '/t1 logo/T1 LOGO DARK.png',
        '/icon-192x192.png',
        '/icon-512x512.png',
        '/logo.png',
      ]).catch(() => {})
    )
  );
  self.skipWaiting();
});

// Serve a branded offline page when navigation fails; network-first for other same-origin requests
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;

  if (
    event.request.mode === 'navigate' ||
    (event.request.method === 'GET' && event.request.headers.get('accept')?.includes('text/html'))
  ) {
    event.respondWith(
      fetch(event.request).catch(() =>
        new Response(
          `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>Offline · Triple One</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; display: flex; min-height: 100dvh; margin: 0; align-items: center; justify-content: center; padding: 1.5rem; background: #0a0a0a; color: #f5f0e8; text-align: center; }
      main { max-width: 22rem; width: 100%; border: 1px solid rgba(186,24,28,0.25); border-radius: 1rem; padding: 2rem 1.5rem; }
      h1 { margin: 0 0 0.75rem; font-size: 1.5rem; color: #f5f0e8; }
      p { margin: 0 0 1.5rem; font-size: 0.95rem; color: #a1a1aa; line-height: 1.5; }
      button { width: 100%; height: 3rem; border: 0; border-radius: 0.75rem; background: linear-gradient(90deg, #ba181c, #7b161b); color: #fff; font-weight: 600; font-size: 0.95rem; cursor: pointer; }
    </style>
  </head>
  <body>
    <main>
      <h1>You're offline</h1>
      <p>Check your internet connection and tap below to reload Triple One.</p>
      <button type="button" onclick="window.location.reload()">Try Again</button>
    </main>
  </body>
</html>`,
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        )
      )
    );
  } else {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request))
    );
  }
});

// Clean up old caches and claim clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});
