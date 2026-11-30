// Peach Ass · service worker: works offline after the first visit.  ✍️ Claude · 2026-12-01
// Bump VERSION whenever you change any file, so phones pick up the update.
//
// How it caches (see DECISIONS.md, "Offline setup"):
// - install: only the app shell, all-or-nothing (the app can't run without it), then skipWaiting.
// - activate: once the new shell is complete, copy photos from older peach-ass-* caches, then delete those caches.
// - photos: filled in the background one by one; a failed photo is skipped and retried on the next open.
// - fetch: cache first; anything fetched from the network (e.g. a photo she opens) is cached too.
const VERSION = 'peach-ass-v8';
const PREFIX = 'peach-ass-';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/i18n.js', 'js/store.js', 'js/ui.js', 'js/bodymap.js', 'js/session.js', 'js/progress.js',
  'data/exercises.json', 'data/cards.json', 'data/cards.zh.json',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'icons/logo.png', 'icons/logo-dark.png', 'icons/logo-mark.png',
];
const PARALLEL = 3;           // photos fetched at a time
const isPhoto = (url) => new URL(url, self.location).pathname.includes('/data/images/');

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // `reload` skips the browser's HTTP cache, so an update never stores an old file under the new version.
    await cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    const shellReady = (await Promise.all(SHELL.map((u) => cache.match(u)))).every(Boolean);
    if (shellReady) {
      for (const key of await caches.keys()) {
        if (!key.startsWith(PREFIX) || key === VERSION) continue;
        // Carry photos over so an update doesn't download them all again.
        const old = await caches.open(key);
        for (const req of await old.keys()) {
          if (!isPhoto(req.url) || await cache.match(req)) continue;
          const res = await old.match(req);
          if (res) await cache.put(req, res);
        }
        await caches.delete(key);
      }
    }
    await self.clients.claim();
  })());
  // Start filling photos; the page also asks for this every time it opens online.
  fillPhotos();
});

// ---------- photos ----------
let filling = null;

async function photoList() {
  const cache = await caches.open(VERSION);
  const res = (await cache.match('data/exercises.json')) || (await fetch('data/exercises.json'));
  const list = await res.json();
  return [...new Set(list.flatMap((e) => e.images || []))];
}

async function photoCount() {
  const cache = await caches.open(VERSION);
  const urls = await photoList();
  const have = (await Promise.all(urls.map((u) => cache.match(u)))).filter(Boolean).length;
  return { have, total: urls.length };
}

async function broadcast(extra = {}) {
  try {
    const status = { type: 'photos', ...(await photoCount()), filling: !!filling, ...extra };
    for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage(status);
  } catch (_) { /* no clients or no list yet */ }
}

function fillPhotos() {
  if (filling) return filling;
  filling = (async () => {
    try {
      const cache = await caches.open(VERSION);
      const missing = [];
      for (const u of await photoList()) if (!(await cache.match(u))) missing.push(u);
      await broadcast();
      for (let i = 0; i < missing.length; i += PARALLEL) {
        await Promise.allSettled(missing.slice(i, i + PARALLEL).map(async (u) => {
          const res = await fetch(u);
          if (res.ok) await cache.put(u, res);
        }));
        await broadcast();
      }
    } catch (_) { /* offline or no list: try again next time */ }
    finally { filling = null; }
    await broadcast({ done: true });
  })();
  return filling;
}

self.addEventListener('message', (event) => {
  const type = event.data?.type;
  if (type === 'fill') event.waitUntil(fillPhotos());
  if (type === 'status') event.waitUntil(broadcast());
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
      return Response.error();   // e.g. a photo that isn't cached yet: the page shows a placeholder
    }
  })());
});
