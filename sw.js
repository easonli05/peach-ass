// Peach Ass · service worker: caches the app, data and every exercise photo so it works in airplane mode.
// Bump VERSION whenever you change any file, so phones pick up the update.  ✍️ Claude · 2026-12-01
const VERSION = 'peach-ass-v6';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/i18n.js', 'js/store.js', 'js/ui.js', 'js/bodymap.js', 'js/session.js', 'js/progress.js',
  'data/exercises.json', 'data/cards.json', 'data/cards.zh.json',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'icons/logo.png', 'icons/logo-dark.png', 'icons/logo-mark.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(SHELL);
    const res = await cache.match('data/exercises.json');
    const list = await res.json();
    await cache.addAll(list.flatMap((e) => e.images));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('peach-ass-') && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Cache first (the gym has bad signal); fall back to the network, then to the app shell.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
      throw err;
    }
  })());
});
