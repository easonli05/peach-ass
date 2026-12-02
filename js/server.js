// Peach Ass · connection to Eason's peach-ass-server (sync + AI coach). See CONNECT-APP.md in that repo.
// The address and token live in their own localStorage key, never in her app data, so they are never in a backup
// and never sent anywhere except as the Authorization header to that one address.  ✍️ Claude · 2026-12-01
import { state, backupText, parseBackup, replaceAll, today, saveStamp } from './store.js';

const KEY = 'peach-ass-server';
// A one-tap setup link may only point at Eason's own server. Stored as a SHA-256 of its origin so this public repo
// doesn't spell the address out. (A server typed in by hand in Settings is the person's own choice.)
const TRUSTED_SETUP_ORIGINS = ['f2b5a5067659684535483e4b97b5d5ca666239a119167bf30392e5d952e79819'];
let memory = null;

function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return clean(JSON.parse(raw)); } catch (_) { /* blocked */ }
  return memory || clean({});
}
function clean(c) {
  c = c && typeof c === 'object' ? c : {};
  const int = (n) => (Number.isInteger(n) && n >= 0 ? n : 0);
  const rev = int(c.rev); const syncedRev = int(c.syncedRev);
  return {
    url: typeof c.url === 'string' ? c.url : '',
    token: typeof c.token === 'string' ? c.token : '',
    version: int(c.version),
    lastSyncAt: typeof c.lastSyncAt === 'string' ? c.lastSyncAt : null,
    rev: c.dirty && rev === syncedRev ? rev + 1 : rev,   // data revision on this phone (older saves had a dirty flag)
    syncedRev,                                            // the revision the server has
    conflict: !!c.conflict,           // the server has workouts this phone doesn't: ask before overwriting
    weekly: c.weekly && typeof c.weekly === 'object' ? c.weekly : null,
    conflictInfo: c.conflictInfo && typeof c.conflictInfo === 'object' ? c.conflictInfo : null,   // what each copy holds, for the choice
    princessLock: c.princessLock === true,   // Eason's princess lock, last known from this server (Queue #70)
  };
}
const conn = load();
let gen = 0;                          // changes on connect, disconnect and restore: older replies are then ignored
function persist() {
  memory = conn;
  try { localStorage.setItem(KEY, JSON.stringify(conn)); return true; } catch (_) { return false; }
}
const isDirty = () => conn.rev !== conn.syncedRev;

export const connected = () => !!(conn.url && conn.token);
export const connectionId = () => gen;   // changes whenever the connection (or her data, by restore) is swapped
export const serverInfo = () => ({ url: conn.url, lastSyncAt: conn.lastSyncAt, conflict: conn.conflict, conflictInfo: conn.conflictInfo, dirty: isDirty() });

// ---------- address and token ----------
export function checkUrl(u) {
  const s = String(u || '').trim().replace(/\/+$/, '');
  let x; try { x = new URL(s); } catch (_) { return null; }
  if (x.protocol !== 'https:' && !(x.protocol === 'http:' && isLocal(x.hostname))) return null;   // https only, except a test server on this device
  if (x.username || x.password || x.search || x.hash || (x.pathname && x.pathname !== '/')) return null;
  return x.origin;
}
const isLocal = (h) => h === 'localhost' || h === '127.0.0.1';
export const checkToken = (tk) => (typeof tk === 'string' && /^pa_[A-Za-z0-9_-]{20,200}$/.test(tk.trim()) ? tk.trim() : null);

export function connect(url, token) {
  const u = checkUrl(url); const tk = checkToken(token);
  if (!u || !tk) return false;
  const same = u === conn.url;
  gen++;
  // rev + 1: her workouts so far go up straight away, before the first coach call, so the coach sees them.
  Object.assign(conn, { url: u, token: tk, conflict: false, rev: conn.rev + 1, ...(same ? {} : { version: 0, lastSyncAt: null, weekly: null, princessLock: false }) });
  const ok = persist();
  settingsChanged();
  refreshSettings();
  return ok;
}
export function disconnect() {
  gen++;
  Object.assign(conn, clean({}), { rev: conn.rev, syncedRev: conn.rev });
  persist();
  settingsChanged();
}

// ---------- princess lock (Queue #70) ----------
// Eason can lock princess mode from his server (`npm run princess -- lock`). While locked, princess mode is off in
// the whole app and its switch is hidden; her own setting (state.profile.princess) is never changed, so unlocking
// brings it back as it was. The app asks on open, when it comes back to the front or online, and hears changes live
// on the notes stream. Offline: the last known value. Not connected: never locked.  ✍️ Claude · 2026-12-02
const settingsListeners = new Set();
export const onSettings = (fn) => { settingsListeners.add(fn); return () => settingsListeners.delete(fn); };
let lastLock = connected() && conn.princessLock;
function settingsChanged() {
  const now = princessLocked();
  if (now === lastLock) return;
  lastLock = now;
  for (const fn of settingsListeners) { try { fn(); } catch (_) { /* a screen that's gone */ } }
}
export const princessLocked = () => connected() && conn.princessLock === true;
function setLock(v, my) {
  if (typeof v !== 'boolean' || my !== gen) return;   // an answer from a connection that's gone is ignored
  if (conn.princessLock !== v) { conn.princessLock = v; persist(); }
  settingsChanged();
}
// Order: the stream's value is always the newest. A /settings answer is used only if no newer /settings request was
// started and no stream value arrived while it was on its way (either would be newer than what it carries).
let refreshId = 0; let streamEpoch = 0;
export async function refreshSettings() {
  if (!connected() || navigator.onLine === false) return;
  const my = gen; const id = ++refreshId; const epoch = streamEpoch;
  const r = await api('/settings', { timeout: 15000, expect: my });
  if (id !== refreshId || epoch !== streamEpoch) return;
  if (r.ok && !r.stale && r.body) setLock(r.body.princessLock, my);
}
function lockFromStream(v, my) {
  if (typeof v !== 'boolean' || my !== gen) return;
  streamEpoch += 1;
  setLock(v, my);
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function trustedForLink(origin) {
  const here = typeof location !== 'undefined' ? location.hostname : '';
  if (isLocal(here) && isLocal(new URL(origin).hostname)) return true;   // testing on this computer only
  try { return TRUSTED_SETUP_ORIGINS.includes(await sha256Hex(origin)); } catch (_) { return false; }
}

// The one-tap link Eason sends: …/peach-ass/#setup=<base64 of {"url":…,"token":…}>.
// Resolves to true / false when the address had a setup link (always removed from the address bar), null otherwise.
export async function takeSetupLink(loc = location) {
  if (!/^#setup=/.test(loc.hash || '')) return null;
  const m = /^#setup=([A-Za-z0-9+/_=-]+)$/.exec(loc.hash || '');
  try { history.replaceState(null, '', loc.pathname + loc.search); } catch (_) { try { loc.hash = ''; } catch (__) {} }
  if (!m) return false;
  return connectFromSetup(m[1]);
}

// iPhone: a web app on the Home Screen has its own storage, separate from Safari, and links always open in Safari.
// So inside the Home Screen app she pastes the same link (or the whole message it came in).
export async function connectFromText(text) {
  const m = /#setup=([A-Za-z0-9+/_=-]+)/.exec(String(text || ''));
  return m ? connectFromSetup(m[1]) : false;
}
export const isHomeScreenApp = () => {
  try { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; } catch (_) { return false; }
};

async function connectFromSetup(code) {
  try {
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    const json = new TextDecoder().decode(Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (ch) => ch.charCodeAt(0)));
    const o = JSON.parse(json);
    const url = checkUrl(o?.url);
    if (!url || !checkToken(o?.token) || !(await trustedForLink(url))) return false;
    return connect(url, o.token);
  } catch (_) { return false; }
}

// ---------- calls ----------
// Each call is tied to the connection it started on. Result: { ok, status, body, stale } or { ok: false, offline: true }.
async function api(path, { method = 'GET', body, timeout = 30000, expect = gen } = {}) {
  if (!connected()) return { ok: false, status: 0, notConnected: true };
  if (expect !== gen) return { ok: false, status: 0, stale: true };    // asked for on a connection that's gone
  const my = gen; const url = conn.url; const token = conn.token;
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url + path, {
      method, signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { ...(path === '/health' ? {} : { Authorization: `Bearer ${token}` }), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null; try { data = await res.json(); } catch (_) { /* not JSON */ }
    return { ok: res.ok, status: res.status, body: data, stale: my !== gen };
  } catch (_) {
    return { ok: false, status: 0, offline: true, stale: my !== gen };
  } finally { clearTimeout(timer); }
}

// Settings "Test connection": /health (no token), then /coach/usage (needs the token).
export async function testConnection() {
  const h = await api('/health', { timeout: 10000 });
  if (!h.ok || !h.body?.ok) return { ok: false, why: h.offline || h.status === 0 ? 'unreachable' : 'notServer' };
  const u = await api('/coach/usage', { timeout: 10000 });
  if (u.status === 401) return { ok: false, why: 'token' };
  if (!u.ok) return { ok: false, why: u.offline ? 'unreachable' : 'notServer' };
  return { ok: true, usage: u.body };
}

// Uploads, restore and "keep mine" run one at a time, in order.
let chain = Promise.resolve();
function serial(fn) { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; }

// What gets uploaded: exactly what Export backup makes (the token is never part of it).
const snapshot = () => JSON.parse(backupText());
const ids = (sessions) => new Set((Array.isArray(sessions) ? sessions : []).map((s) => s && s.id).filter(Boolean));
const STALE = { ok: false, stale: true };
const withoutStamp = (o) => { const c = { ...(o || {}) }; delete c.exportedAt; return JSON.stringify(c); };
const summary = (st) => {
  const done = (Array.isArray(st?.sessions) ? st.sessions : []).filter((s) => s && typeof s.date === 'string');
  return { workouts: done.length, last: done.map((s) => s.date).sort().at(-1) || null };
};
// "Which copy?": what the server and this phone each hold, so she can choose knowing the difference.
function setConflict(serverState, kind) {
  Object.assign(conn, { conflict: true, conflictInfo: { kind, server: summary(serverState), phone: summary(state) } });
  persist();
  return { ok: false, conflict: true };
}

// One upload pass. Repeats while her data changed during the upload, so a workout finished meanwhile goes up too.
// 409 → if the server has workouts this phone doesn't, stop and ask (conflict); otherwise send again on top of the
// server's newest version.
async function upload(my) {
  // The first upload from this install to this server: if the server already holds a different backup (another
  // phone, Safari vs the Home Screen app, an older copy), nothing is sent until she chooses which copy to keep.
  const firstSync = conn.version === 0 && !conn.lastSyncAt;
  if (firstSync) {
    const g = await api('/sync', { expect: my });
    if (g.stale || my !== gen) return STALE;
    if (!g.ok) return { ok: false, offline: !!g.offline, status: g.status };
    if (g.body?.state && Number.isInteger(g.body.version) && g.body.version > 0) {
      const revChecked = conn.rev;
      if (withoutStamp(g.body.state) !== withoutStamp(snapshot())) return setConflict(g.body.state, 'first');
      // Same content: adopt the server's version and count this revision as synced. No upload is sent.
      Object.assign(conn, { version: g.body.version, lastSyncAt: g.body.updatedAt || new Date().toISOString(), syncedRev: revChecked, conflict: false, conflictInfo: null }); persist();
    }
  }
  for (let round = 0; round < 4; round++) {
    if (!connected() || my !== gen) return STALE;
    if (!isDirty()) return { ok: true };
    const sentRev = conn.rev;
    let base = conn.version; let r;
    for (let tries = 0; tries < 2; tries++) {
      r = await api('/sync', { method: 'PUT', body: { baseVersion: base, state: snapshot() }, expect: my });
      if (r.stale || my !== gen) return STALE;
      if (r.status === 409 && r.body?.latest) {
        const latest = r.body.latest;
        // Still the first sync (another install wrote meanwhile): the same rule as above, any difference → ask.
        if (firstSync && !conn.lastSyncAt) {
          if (withoutStamp(latest.state) !== withoutStamp(snapshot())) return setConflict(latest.state, 'first');
          Object.assign(conn, { version: latest.version, lastSyncAt: latest.updatedAt || new Date().toISOString(), syncedRev: sentRev }); persist();
          r = { ok: true, body: { version: latest.version, updatedAt: latest.updatedAt } };
          break;
        }
        const mine = ids(state.sessions);
        if ([...ids(latest.state?.sessions)].some((id) => !mine.has(id))) return setConflict(latest.state, 'missing');
        base = latest.version; continue;
      }
      break;
    }
    if (!(r.ok && Number.isInteger(r.body?.version))) return { ok: false, offline: !!r.offline, status: r.status };
    Object.assign(conn, { version: r.body.version, lastSyncAt: r.body.updatedAt || new Date().toISOString(), syncedRev: sentRev, conflict: false, conflictInfo: null });
    persist();
  }
  return isDirty() ? { ok: false } : { ok: true };
}

// An upload waiting its turn is shared, but only on the same connection; one already running is not (it may hold
// older data). Every queued step keeps the connection it was asked on and does nothing if that has changed.
let queued = null;
// Screens showing sync state redraw when an upload finishes (e.g. the "which copy?" choice appears).
const announce = (r) => { try { document.dispatchEvent(new CustomEvent('peach-sync', { detail: r })); } catch (_) {} return r; };
export function backup() {
  if (!connected()) return Promise.resolve({ ok: false, notConnected: true });
  if (conn.conflict) return Promise.resolve({ ok: false, conflict: true });
  const my = gen;
  if (queued && queued.gen === my) return queued.p;
  const entry = { gen: my, p: null };
  entry.p = serial(() => { if (queued === entry) queued = null; return upload(my); }).then(announce);
  queued = entry;
  return entry.p;
}
export function markDirty() { conn.rev += 1; persist(); }

// After a conflict, "keep this phone's copy": overwrite the server's newest version on purpose.
export function keepMine() {
  const my = gen;
  return serial(async () => {
    const r = await api('/sync', { expect: my });
    if (r.stale || my !== gen) return STALE;
    if (!r.ok || !Number.isInteger(r.body?.version)) return { ok: false, offline: !!r.offline };
    Object.assign(conn, { version: r.body.version, lastSyncAt: conn.lastSyncAt || r.body.updatedAt || new Date().toISOString(), conflict: false, conflictInfo: null, rev: conn.rev + 1 }); persist();
    return upload(my);
  });
}

// Restore from server: the same checks and path as Import backup. If anything on the phone was saved after she said
// yes (a workout, a setting, a coach reply), nothing is replaced and she is asked again.
export function restore() {
  const my = gen; const savedAtYes = saveStamp();
  return serial(async () => {
    const r = await api('/sync', { expect: my });
    if (r.stale || my !== gen) return STALE;
    if (saveStamp() !== savedAtYes) return { ok: false, changed: true };
    if (!r.ok) return { ok: false, offline: !!r.offline, status: r.status };
    if (!r.body?.state) return { ok: false, empty: true };
    replaceAll(parseBackup(JSON.stringify(r.body.state)));   // throws a friendly error if the copy is damaged
    gen++;
    Object.assign(conn, { version: r.body.version, lastSyncAt: r.body.updatedAt || new Date().toISOString(), rev: conn.rev + 1, conflict: false, conflictInfo: null, weekly: null });
    conn.syncedRev = conn.rev;
    persist();
    return { ok: true };
  });
}

// Before asking the coach: back up unsynced workouts first so it sees them (never blocks for long).
async function syncFirst() {
  if (!isDirty() || conn.conflict) return;
  await Promise.race([backup(), new Promise((r) => setTimeout(r, 8000))]);
}

// ---------- coach ----------
export async function ask({ question, history, context, lang, princessMode }) {
  const my = gen;
  await syncFirst();
  return api('/coach/ask', { method: 'POST', body: { question, history, ...(context ? { context } : {}), lang, princessMode }, timeout: 60000, expect: my });
}

// The weekly card: the server caches per week; the phone asks at most once a day per language and princess setting.
export function cachedWeekly(lang, princessMode) {
  const w = conn.weekly;
  return w && w.url === conn.url && w.day === today() && w.lang === lang && w.princess === !!princessMode ? w : null;
}
export async function weekly(lang, princessMode) {
  const hit = cachedWeekly(lang, princessMode);
  if (hit) return { ok: true, summary: hit.summary };
  const my = gen;
  await syncFirst();
  const r = await api('/coach/weekly', { method: 'POST', body: { lang, princessMode }, timeout: 60000, expect: my });
  if (r.stale) return { ok: false, stale: true };
  const s = r.body?.summary;
  // Cached only when her latest workouts are on the server (otherwise it may be a "no data yet" answer).
  if (r.ok && typeof s === 'string' && !r.body.limited && !r.body.error) {
    if (!isDirty()) { conn.weekly = { url: conn.url, day: today(), lang, princess: !!princessMode, summary: s }; persist(); }
    return { ok: true, summary: s };
  }
  return { ok: false, offline: !!r.offline, status: r.status, message: typeof s === 'string' ? s : null };
}

// ---------- 留言板 (notes with Eason) ----------
export const notesList = (since) => api(`/notes${Number.isInteger(since) && since > 0 ? `?since=${since}` : ''}`, { timeout: 15000 });

// Live updates: reads /notes/stream with fetch (EventSource can't send the token) and calls onEvent for each change.
// Resolves when the stream ends or fails; the caller then polls. stop() ends it. A stream that says nothing within
// 10 s of opening, or goes quiet for 60 s (the server pings every 25 s), counts as not working: a tunnel holding it.
export function notesStream(onEvent) {
  const ctl = new AbortController();
  const my = gen;
  let why = null; let watch = null;
  const quiet = (ms, reason) => { clearTimeout(watch); watch = setTimeout(() => { why = reason; ctl.abort(); }, ms); };
  const done = (async () => {
    if (!connected()) return 'not_connected';
    try {
      quiet(10000, 'no_stream');
      const res = await fetch(conn.url + '/notes/stream', { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Authorization: `Bearer ${conn.token}` } });
      if (!res.ok || !res.body || !/text\/event-stream/.test(res.headers.get('content-type') || '')) return 'no_stream';
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = ''; let heard = false;
      for (;;) {
        const { value, done: end } = await reader.read();
        if (end || my !== gen) return 'ended';
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = /^event: (\w+)$/m.exec(block)?.[1];
          // The 10 s start deadline holds until a whole "hello" arrives; after that, only whole events or the
          // server's ": ping" lines count as signs of life (stray bytes don't).
          if (ev === 'hello') heard = true;
          if (heard && (ev === 'hello' || ev === 'note' || ev === 'settings' || /^: ping\b/m.test(block))) quiet(60000, 'stalled');
          // hello and settings carry the princess lock (app tokens only); anything else in them is ignored
          if (ev === 'hello' || ev === 'settings') {
            try { lockFromStream(JSON.parse(/^data: (.*)$/m.exec(block)?.[1] || 'null')?.princessLock, my); } catch (_) { /* not JSON */ }
          }
          if (ev === 'hello' || ev === 'note') onEvent(ev);
        }
      }
    } catch (_) { return why || 'ended'; }
    finally { clearTimeout(watch); }
  })();
  return { done, stop: () => { why = 'stopped'; ctl.abort(); } };
}
