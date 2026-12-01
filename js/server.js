// Peach Ass · connection to Eason's peach-ass-server (sync + AI coach). See CONNECT-APP.md in that repo.
// The address and token live in their own localStorage key, never in her app data, so they are never in a backup
// and never sent anywhere except as the Authorization header to that one address.  ✍️ Claude · 2026-12-01
import { state, backupText, parseBackup, replaceAll, today } from './store.js';

const KEY = 'peach-ass-server';
let memory = null;

function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return clean(JSON.parse(raw)); } catch (_) { /* blocked */ }
  return memory || clean({});
}
function clean(c) {
  c = c && typeof c === 'object' ? c : {};
  return {
    url: typeof c.url === 'string' ? c.url : '',
    token: typeof c.token === 'string' ? c.token : '',
    version: Number.isInteger(c.version) && c.version >= 0 ? c.version : 0,
    lastSyncAt: typeof c.lastSyncAt === 'string' ? c.lastSyncAt : null,
    dirty: !!c.dirty,                 // a finished workout not backed up yet
    conflict: !!c.conflict,           // the server has workouts this phone doesn't: ask before overwriting
    weekly: c.weekly && typeof c.weekly === 'object' ? c.weekly : null,
  };
}
const conn = load();
function persist() {
  memory = conn;
  try { localStorage.setItem(KEY, JSON.stringify(conn)); return true; } catch (_) { return false; }
}

export const connected = () => !!(conn.url && conn.token);
export const serverInfo = () => ({ url: conn.url, lastSyncAt: conn.lastSyncAt, conflict: conn.conflict, dirty: conn.dirty });

// ---------- address and token ----------
export function checkUrl(u) {
  const s = String(u || '').trim().replace(/\/+$/, '');
  let x; try { x = new URL(s); } catch (_) { return null; }
  const local = x.hostname === 'localhost' || x.hostname === '127.0.0.1';
  if (x.protocol !== 'https:' && !(x.protocol === 'http:' && local)) return null;   // https only, except a test server on this device
  if (x.username || x.password || x.search || x.hash || (x.pathname && x.pathname !== '/')) return null;
  return x.origin;
}
export const checkToken = (tk) => (typeof tk === 'string' && /^pa_[A-Za-z0-9_-]{20,200}$/.test(tk.trim()) ? tk.trim() : null);

export function connect(url, token) {
  const u = checkUrl(url); const tk = checkToken(token);
  if (!u || !tk) return false;
  const same = u === conn.url;
  // dirty: her workouts so far go up before the first coach call, so the coach sees them.
  Object.assign(conn, { url: u, token: tk, conflict: false, dirty: true, ...(same ? {} : { version: 0, lastSyncAt: null, weekly: null }) });
  return persist();
}
export function disconnect() {
  Object.assign(conn, clean({}));
  persist();
}

// The one-tap link Eason sends: …/peach-ass/#setup=<base64 of {"url":…,"token":…}>.
// Returns true / false when the address had a setup link (and always removes it from the address bar), null otherwise.
export function takeSetupLink(loc = location) {
  const m = /^#setup=([A-Za-z0-9+/_=-]+)$/.exec(loc.hash || '');
  if (!/^#setup=/.test(loc.hash || '')) return null;
  try { history.replaceState(null, '', loc.pathname + loc.search); } catch (_) { try { loc.hash = ''; } catch (__) {} }
  if (!m) return false;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = new TextDecoder().decode(Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (ch) => ch.charCodeAt(0)));
    const o = JSON.parse(json);
    return connect(o?.url, o?.token);
  } catch (_) { return false; }
}

// ---------- calls ----------
// Result: { ok, status, body } or { ok: false, offline: true } when the server can't be reached.
async function api(path, { method = 'GET', body, timeout = 30000 } = {}) {
  if (!connected()) return { ok: false, status: 0, notConnected: true };
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(conn.url + path, {
      method, signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { ...(path === '/health' ? {} : { Authorization: `Bearer ${conn.token}` }), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null; try { data = await res.json(); } catch (_) { /* not JSON */ }
    return { ok: res.ok, status: res.status, body: data };
  } catch (_) {
    return { ok: false, status: 0, offline: true };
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

// What gets uploaded: exactly what Export backup makes (the token is never part of it).
const snapshot = () => JSON.parse(backupText());
const ids = (sessions) => new Set((Array.isArray(sessions) ? sessions : []).map((s) => s && s.id).filter(Boolean));

// Back up now. 409 → if the server has workouts this phone doesn't, stop and ask (conflict); otherwise send again
// on top of the server's newest version.
let syncing = null;
export function backup() {
  if (!connected()) return Promise.resolve({ ok: false, notConnected: true });
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      let base = conn.version;
      for (let tries = 0; tries < 2; tries++) {
        const r = await api('/sync', { method: 'PUT', body: { baseVersion: base, state: snapshot() } });
        if (r.ok && Number.isInteger(r.body?.version)) {
          Object.assign(conn, { version: r.body.version, lastSyncAt: r.body.updatedAt || new Date().toISOString(), dirty: false, conflict: false });
          persist(); return { ok: true };
        }
        if (r.status === 409 && r.body?.latest) {
          const latest = r.body.latest;
          const mine = ids(state.sessions);
          const theirsOnly = [...ids(latest.state?.sessions)].some((id) => !mine.has(id));
          if (theirsOnly) { conn.conflict = true; conn.dirty = true; persist(); return { ok: false, conflict: true }; }
          base = latest.version; continue;
        }
        conn.dirty = true; persist();
        return { ok: false, offline: !!r.offline, status: r.status };
      }
      conn.dirty = true; persist(); return { ok: false };
    } finally { syncing = null; }
  })();
  return syncing;
}
export function markDirty() { conn.dirty = true; persist(); }

// After a conflict, "keep this phone's copy": overwrite the server's newest version on purpose.
export async function keepMine() {
  const r = await api('/sync');
  if (!r.ok || !Number.isInteger(r.body?.version)) return { ok: false, offline: !!r.offline };
  conn.version = r.body.version; conn.conflict = false; persist();
  return backup();
}

// Restore from server: the same checks and path as Import backup.
export async function restore() {
  const r = await api('/sync');
  if (!r.ok) return { ok: false, offline: !!r.offline, status: r.status };
  if (!r.body?.state) return { ok: false, empty: true };
  replaceAll(parseBackup(JSON.stringify(r.body.state)));   // throws a friendly error if the copy is damaged
  Object.assign(conn, { version: r.body.version, lastSyncAt: r.body.updatedAt || null, dirty: false, conflict: false, weekly: null });
  persist();
  return { ok: true };
}

// Before asking the coach: back up unsynced workouts first so it sees them (never blocks for long).
async function syncFirst() {
  if (!conn.dirty || conn.conflict) return;
  await Promise.race([backup(), new Promise((r) => setTimeout(r, 8000))]);
}

// ---------- coach ----------
export async function ask({ question, history, context, lang, princessMode }) {
  await syncFirst();
  return api('/coach/ask', { method: 'POST', body: { question, history, ...(context ? { context } : {}), lang, princessMode }, timeout: 60000 });
}

// The weekly card: the server caches per week; the phone asks at most once a day per language and princess setting.
export function cachedWeekly(lang, princessMode) {
  const w = conn.weekly;
  return w && w.day === today() && w.lang === lang && w.princess === !!princessMode ? w : null;
}
export async function weekly(lang, princessMode) {
  const hit = cachedWeekly(lang, princessMode);
  if (hit) return { ok: true, summary: hit.summary };
  await syncFirst();
  const r = await api('/coach/weekly', { method: 'POST', body: { lang, princessMode }, timeout: 60000 });
  const s = r.body?.summary;
  // Cached only when her latest workouts are on the server (otherwise it may be a "no data yet" answer).
  if (r.ok && typeof s === 'string' && !r.body.limited && !r.body.error && !conn.dirty) {
    conn.weekly = { day: today(), lang, princess: !!princessMode, summary: s }; persist();
    return { ok: true, summary: s };
  }
  return { ok: false, offline: !!r.offline, status: r.status, message: typeof s === 'string' ? s : null };
}
