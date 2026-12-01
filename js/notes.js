// Peach Ass · 留言板: notes from Eason on Home. Read-only: Ruby reads, Eason writes on his own page.
// The last notes are kept on the phone (own localStorage key, not in backups) so they still show offline.
// Live updates only while Home or the notes view is open and the app is in front: the server's stream if it works,
// otherwise a check every 20 seconds; once more whenever the app comes back to the front.  ✍️ Claude · 2026-12-01
import { esc } from './ui.js';
import { t, locale } from './i18n.js';
import * as server from './server.js';

const KEY = 'peach-ass-notes';
const POLL_MS = 20000;

function load() {
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && Array.isArray(o.notes)) return o; } catch (_) {}
  return { notes: [], latest: 0, seen: 0, server: '' };
}
let box = load();
function persist() { try { localStorage.setItem(KEY, JSON.stringify(box)); } catch (_) {} }

const isNote = (n) => n && Number.isInteger(n.id) && typeof n.text === 'string' && typeof n.createdAt === 'string';
// The phone's notes belong to one server; after switching servers nothing old is shown (or counted as unread).
const mine = () => (box.server && box.server === server.serverInfo().url ? box.notes : []);
export const latestNote = () => mine().at(-1) || null;
export const hasUnread = () => (latestNote()?.id || 0) > (box.seen || 0);

// Merge a server answer into the phone's copy (last 20 kept); notes Eason deleted (not in `ids`) are dropped.
// Only an answer from the connection the request started on counts (`url`, and `stale` from server.js).
function merge(r, url) {
  if (!r?.ok || r.stale || !r.body || !Array.isArray(r.body.notes) || url !== server.serverInfo().url) return false;
  if (box.server !== url) box = { notes: [], latest: 0, seen: 0, server: url };   // another server: start over
  const byId = new Map(box.notes.map((n) => [n.id, n]));
  for (const n of r.body.notes) if (isNote(n)) byId.set(n.id, { id: n.id, text: n.text, createdAt: n.createdAt });
  const kept = Array.isArray(r.body.ids) ? new Set(r.body.ids) : null;
  box.notes = [...byId.values()].filter((n) => !kept || kept.has(n.id)).sort((a, b) => a.id - b.id).slice(-20);
  box.latest = Math.max(box.latest || 0, Number(r.body.latest) || 0);
  persist();
  return true;
}

// One request at a time; a change that arrives during it queues exactly one more, so nothing is missed. If deletions
// left fewer notes on the phone than the server keeps (up to 20), the latest 20 are fetched again in full.
let busy = null; let again = false;
// Only in front, online and connected; checked before every request (a queued pass while the app went to the
// background just stops: coming back to the front checks again).
const canFetch = () => server.connected() && navigator.onLine !== false && document.visibilityState !== 'hidden';
export function refresh() {
  if (!canFetch()) return Promise.resolve(false);
  if (busy) { again = true; return busy; }
  busy = (async () => {
    let ok = false;
    do {
      again = false;
      if (!canFetch()) break;
      const url = server.serverInfo().url;
      const same = box.server === url;
      const r = await server.notesList(same && box.latest ? box.latest : 0);
      if (merge(r, url)) {
        ok = true;
        const kept = r.body.ids.length;
        if (box.notes.length < Math.min(20, kept) && same && box.latest && canFetch()) {   // a gap: refill from the latest 20
          const full = await server.notesList(0);
          if (merge(full, url)) box.notes = box.notes.filter((n) => full.body.ids.includes(n.id)).slice(-20), persist();
        }
        changed();
      }
    } while (again);
    return ok;
  })().finally(() => { busy = null; });
  return busy;
}

// ---------- live updates (only while Home or the notes view is in front) ----------
let live = null;   // { stream, timer }
let onChange = null;
function changed() { paintDot(); onChange?.(); }
export function startLive(redraw) {
  onChange = redraw;
  if (live || !server.connected() || document.visibilityState === 'hidden' || navigator.onLine === false) return;   // offline: nothing to fetch; 'online' starts it
  live = { stream: null, timer: null };
  refresh();
  openStream(live);
}
// The server closes each stream after 10 minutes: one that worked for a while is simply opened again. One that
// fails or drops quickly means the tunnel doesn't carry it, so the phone checks every 20 seconds instead.
function openStream(l) {
  const t0 = Date.now();
  // "hello" too: a note posted between the first check and the stream starting is fetched right away.
  const s = server.notesStream((ev) => { if (ev === 'note' || ev === 'hello') refresh(); });   // new, deleted, or catching up
  l.stream = s;
  s.done.then((why) => {
    if (live !== l || l.stream !== s) return;
    l.stream = null;
    if (why === 'ended' && Date.now() - t0 > 60000) { refresh(); openStream(l); return; }
    l.timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, POLL_MS);
  });
}
export function stopLive() {
  onChange = null;              // leaving the screen: nothing may restart for it later
  if (!live) return;
  live.stream?.stop(); clearInterval(live.timer);
  live = null;
}
let restart = null;   // the screen's redraw, kept so live updates can resume when the app comes back
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { restart = onChange; stopLive(); return; }
  refresh();                                // back in front: check once, on any screen (the Home dot shows up)
  if (restart) { const r = restart; restart = null; startLive(r); }
});
window.addEventListener('online', () => { refresh(); if (onChange && !live) startLive(onChange); });
window.addEventListener('offline', () => { if (live) { const r = onChange; stopLive(); onChange = r; } });   // keep the screen's redraw for 'online'

// The small peach dot on the Home tab for a note she hasn't seen.
export function paintDot() {
  const home = document.querySelector('#tabs a[data-tab="home"]');
  if (home) home.classList.toggle('has-dot', server.connected() && hasUnread());
}
export function markSeen() {
  const id = latestNote()?.id || 0;
  if (id > (box.seen || 0)) { box.seen = id; persist(); }
  paintDot();
}

// "剛剛", "3 小時前" / "just now", "3 h ago"
export function ago(iso) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (!Number.isFinite(s)) return '';
  if (s < 60) return t('notes.now');
  if (s < 3600) return t('notes.min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('notes.hour', { n: Math.floor(s / 3600) });
  if (s < 7 * 86400) return t('notes.day', { n: Math.floor(s / 86400) });
  return new Date(iso).toLocaleDateString(locale(), { month: 'short', day: 'numeric' });
}

// ---------- Home card ----------
export function noteCardHTML() {
  if (!server.connected()) return '';
  const n = latestNote();
  if (!n) return '';
  return `<a class="eason-note note-card" href="#/notes" aria-label="${esc(t('notes.open'))}">
    <span class="eason-note__from">💌 ${t('cheer.from')}<span class="note-card__time">${esc(ago(n.createdAt))}</span></span>
    <p>${esc(n.text)}</p>
  </a>`;
}

// ---------- the notes view: the last 20, newest at the bottom ----------
export function renderNotes(main, go) {
  if (!server.connected()) { go('home'); return; }
  const offline = navigator.onLine === false;
  const rows = mine().map((n) => `<li class="msg msg--coach note-item"><p>${esc(n.text)}<span class="note-item__time">${esc(ago(n.createdAt))}</span></p></li>`).join('');
  main.innerHTML = `
    <header class="topbar"><a class="back" href="#/home" aria-label="${esc(t('notes.back'))}">‹</a>
      <div><p class="eyebrow">💌</p><h1>${t('notes.title')}</h1>${offline ? `<p class="muted small">${t('notes.offline')}</p>` : ''}</div></header>
    <ol class="chat__list notes-list">${rows || `<li class="muted">${t('notes.none')}</li>`}</ol>`;
  markSeen();
  main.querySelector('.notes-list li:last-child')?.scrollIntoView({ block: 'end' });
}
