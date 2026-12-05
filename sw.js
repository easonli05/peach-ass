// Peach Ass · service worker: works offline after the first visit.  ✍️ Claude · 2026-12-01
// Bump VERSION whenever you change any file, so phones pick up the update.
//
// How it caches (see DECISIONS.md, "Offline setup"):
// - install: only the app shell, all-or-nothing (the app can't run without it), then skipWaiting.
// - activate: once the new shell is complete, move photos out of older peach-ass-* caches one by one, delete
//   each old cache once it's empty, then take control. A failed move never blocks this.
// - photos: the page asks for a background fill (on load, online, controller change); one at a time, a failed
//   photo is skipped and retried on the next open.
// - fetch: cache first; anything fetched from the network (e.g. a photo she opens) is cached too.
const VERSION = 'peach-ass-v40';   // same number as APP_VERSION in js/app.js
const PREFIX = 'peach-ass-';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/i18n.js', 'js/bodydata.js', 'js/cheers.js', 'js/store.js', 'js/ui.js', 'js/bodymap.js', 'js/session.js', 'js/progress.js', 'js/coach.js', 'js/server.js', 'js/notes.js',
  'data/exercises.json', 'data/cards.json', 'data/cards.zh.json', 'data/cheers.json',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'icons/logo.png', 'icons/logo-dark.png', 'icons/logo-mark.png',
];
const OPTIONAL = ['data/videos.json'];   // Ariel's demo links: nice to have, edited by hand
const PARALLEL = 1;           // photos are fetched one at a time
// Photos are kept across versions: the exercise photos and wger.de pictures (data/wger/images/). data/wger.json
// itself is fetched fresh for each version.
const isPhoto = (url) => { const p = new URL(url, self.location).pathname; return p.includes('/data/images/') || p.includes('/data/wger/images/'); };
const isThumb = (url) => new URL(url, self.location).pathname.includes('/data/thumbs/');
// Thumbnails always skip the browser's HTTP cache, so a stale drawing can never be stored under a new version.
const fresh = (u) => new Request(u, { cache: 'reload' });

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // `reload` skips the browser's HTTP cache, so an update never stores an old file under the new version.
    await cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
    // Optional extras: cached if they load, never allowed to fail the install.
    // The drawn thumbnails (data/thumbs/<exercise id>.svg, ~84 KB in all) are listed from data/cards.json.
    for (const u of [...OPTIONAL, ...(await thumbList())]) {
      try { const res = await fetch(new Request(u, { cache: 'reload' })); if (res.ok) await cache.put(u, res); } catch (_) { /* skip */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try { await migrateOldCaches(); } catch (_) { /* never let the photo move block the new version */ }
    await self.clients.claim();
    // The photo fill is started by the page (message 'fill', on load and on controllerchange), so it runs under
    // that message's waitUntil and doesn't hold up activation or the page's first requests.
  })());
});

// Move photos out of older peach-ass-* caches, one at a time (copy, then remove from the old cache), so two full
// copies never need to fit at once. An old cache is deleted only once it is empty of photos; if storage runs out,
// it stays, and the fetch handler still serves photos from it.
async function migrateOldCaches() {
  const cache = await caches.open(VERSION);
  const shellReady = (await Promise.all(SHELL.map((u) => cache.match(u)))).every(Boolean);
  if (!shellReady) return;
  for (const key of await caches.keys()) {
    if (!key.startsWith(PREFIX) || key === VERSION) continue;
    const old = await caches.open(key);
    let complete = true;
    for (const req of await old.keys()) {
      if (!isPhoto(req.url)) continue;   // thumbnails are not carried over: each version fetches its own
      try {
        if (!(await cache.match(req))) {
          const res = await old.match(req);
          if (res) await cache.put(req, res);
        }
        await old.delete(req);
      } catch (_) { complete = false; break; }
    }
    if (complete) await caches.delete(key);
  }
}

// ---------- drawn thumbnails ----------
async function thumbList() {
  try {
    const cache = await caches.open(VERSION);
    const res = (await cache.match('data/cards.json')) || (await fetch('data/cards.json'));
    return Object.keys((await res.json()).exercises || {}).map((id) => `data/thumbs/${id}.svg`);
  } catch (_) { return []; }
}

// ---------- photos ----------
let filling = null;

async function photoList() {
  const cache = await caches.open(VERSION);
  const res = (await cache.match('data/exercises.json')) || (await fetch('data/exercises.json'));
  const list = await res.json();
  // wger.de extras: the file and its pictures are filled in the background, one at a time, like the photos.
  const w = await wgerManifest();
  const wger = w ? ['data/wger.json', ...w.images] : [];
  return [...new Set([...list.flatMap((e) => e.images || []), ...wger])];
}

// ---------- wger.de manifest: one loader for the page and the background fill ----------
// The first time this worker version needs it, data/wger.json is fetched fresh (cache: 'reload'), checked, and that
// same response is stored; after that the stored copy is used (and offline). Only picture paths inside
// data/wger/images/ are ever fetched or kept.
const WGER_FILE = /^data\/wger\/images\/[A-Za-z0-9_-][A-Za-z0-9._-]*$/;   // a file name, never "." or ".."
let wgerFresh = null;   // a promise of { json, images } | null, once per worker (= per version)
async function wgerManifest() {
  if (!wgerFresh) {
    wgerFresh = (async () => {
      const cache = await caches.open(VERSION);
      try {
        const res = await fetch(new Request('data/wger.json', { cache: 'reload' }));
        if (res.ok) {
          const parsed = parseWger(await res.clone().json());   // checked first; only a valid manifest is stored
          if (parsed) { await cache.put('data/wger.json', res); return parsed; }
        }
      } catch (_) { /* offline or not JSON: fall back to this version's stored copy */ }
      const old = await cache.match('data/wger.json');
      if (old) { try { const parsed = parseWger(await old.json()); if (parsed) return parsed; } catch (_) { /* damaged */ } }
      wgerFresh = null;   // nothing usable: try again next time
      return null;
    })();
  }
  return wgerFresh;
}
// A valid manifest: { exercises: { <id>: { images?: [...], ... } } } with plain objects throughout. Anything else
// (null, an array, a bad entry) is not a manifest: nothing is stored and nothing is pruned. {"exercises":{}} is valid
// (every picture withdrawn).
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
function parseWger(json) {
  if (!isObj(json) || !isObj(json.exercises)) return null;
  const entries = Object.values(json.exercises);
  if (!entries.every((e) => isObj(e) && (e.images === undefined || (Array.isArray(e.images) && e.images.every(isObj))))) return null;
  const images = entries.flatMap((e) => (e.images || []).map((i) => i.file)).filter((f) => typeof f === 'string' && WGER_FILE.test(f));
  return { json, images };
}

async function photoCount() {
  const cache = await caches.open(VERSION);
  const urls = await photoList();
  const have = (await Promise.all(urls.map(async (u) => (await cache.match(u)) || (await caches.match(u))))).filter(Boolean).length;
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
      try { await migrateOldCaches(); } catch (_) { /* storage full: keep what we have */ }
      const cache = await caches.open(VERSION);
      // Thumbnails that didn't load at install get another try here (not counted in the photo total).
      await Promise.allSettled((await thumbList()).map(async (u) => {
        if (await cache.match(u)) return;   // only this version's cache counts, so a missing drawing stays eligible
        const res = await fetch(fresh(u)); if (res.ok) await cache.put(u, res);
      }));
      const missing = [];
      const wanted = await photoList();
      for (const u of wanted) if (!(await cache.match(u))) missing.push(u);
      // wger pictures that aren't in the current list (replaced or withdrawn) are removed from every cache.
      try {
        const manifest = await wgerManifest();   // pruned only against a manifest that loaded (an empty list clears all)
        const keep = new Set((manifest ? manifest.images : []).map((u) => new URL(u, self.location).href));
        if (manifest) for (const key of await caches.keys()) {
          if (!key.startsWith(PREFIX)) continue;
          const cc = await caches.open(key);
          for (const req of await cc.keys()) if (req.url.includes('/data/wger/images/') && !keep.has(req.url)) await cc.delete(req);
        }
      } catch (_) { /* tidy next time */ }
      await broadcast();
      for (let i = 0; i < missing.length; i += PARALLEL) {
        await Promise.allSettled(missing.slice(i, i + PARALLEL).map(async (u) => {
          if (await caches.match(u)) return;           // recheck: cached meanwhile (opened, or still in an old cache)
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
  // The page's request for data/wger.json goes through the same loader as the background fill.
  if (new URL(req.url).pathname.endsWith('/data/wger.json')) {
    event.respondWith((async () => {
      const m = await wgerManifest();
      if (m) return new Response(JSON.stringify(m.json), { headers: { 'Content-Type': 'application/json' } });
      return Response.error();
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = (await cache.match(req, { ignoreSearch: true })) || (isPhoto(req.url) && await caches.match(req, { ignoreSearch: true }));
    if (hit) return hit;
    try {
      const res = await fetch(isThumb(req.url) ? fresh(req.url) : req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
      return Response.error();   // e.g. a photo that isn't cached yet: the page shows a placeholder
    }
  })());
});
