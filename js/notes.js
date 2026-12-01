// Peach Ass · 留言板: notes from Eason on Home, with a ❤️ and a one-line reply.
// The last notes are kept on the phone (own localStorage key, not in backups) so they still show offline.
// Live updates only while Home or the notes view is open and the app is in front: the server's stream if it works,
// otherwise a check every 20 seconds; once more whenever the app comes back to the front.  ✍️ Claude · 2026-12-01
import { esc, toast } from './ui.js';
import { t, locale } from './i18n.js';
import * as server from './server.js';

const KEY = 'peach-ass-notes';
const MAX = 200;
const POLL_MS = 20000;

function load() {
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && Array.isArray(o.notes)) return o; } catch (_) {}
  return { notes: [], latest: 0, seen: 0, hearted: [], server: '' };
}
let box = load();
function persist() { try { localStorage.setItem(KEY, JSON.stringify(box)); } catch (_) {} }

const isNote = (n) => n && Number.isInteger(n.id) && (n.author === 'eason' || n.author === 'ruby') && typeof n.text === 'string';
const easonNotes = () => box.notes.filter((n) => n.author === 'eason');
export const latestNote = () => easonNotes().at(-1) || null;
export const hasUnread = () => (latestNote()?.id || 0) > (box.seen || 0);

// Merge a server reply into the phone's copy (last 20 kept).
function merge(r) {
  if (!r?.ok || !r.body || !Array.isArray(r.body.notes)) return false;
  const url = server.serverInfo().url;
  if (box.server !== url) box = { notes: [], latest: 0, seen: 0, hearted: [], server: url };   // another server: start over
  const byId = new Map(box.notes.map((n) => [n.id, n]));
  for (const n of r.body.notes) if (isNote(n)) byId.set(n.id, n);
  const hearted = new Set(Array.isArray(r.body.hearted) ? r.body.hearted : []);
  box.notes = [...byId.values()].sort((a, b) => a.id - b.id).slice(-20)
    .map((n) => ({ ...n, heartedAt: hearted.has(n.id) ? n.heartedAt || new Date().toISOString() : null }));   // the server lists every hearted note
  box.latest = Math.max(box.latest || 0, Number(r.body.latest) || 0);
  persist();
  return true;
}

let busy = null;
export function refresh() {
  if (!server.connected() || navigator.onLine === false) return Promise.resolve(false);
  if (busy) return busy;
  const sameServer = box.server === server.serverInfo().url;
  busy = server.notesList(sameServer && box.latest ? box.latest : 0).then((r) => { const ok = merge(r); if (ok) changed(); return ok; })
    .finally(() => { busy = null; });
  return busy;
}

// ---------- live updates (only while Home or the notes view is in front) ----------
let live = null;   // { stream, timer }
let onChange = null;
function changed() { paintDot(); onChange?.(); }
export function startLive(redraw) {
  onChange = redraw;
  if (live || !server.connected() || document.visibilityState === 'hidden') return;
  live = { stream: null, timer: null };
  refresh();
  openStream(live);
}
// The server closes each stream after 10 minutes: one that worked for a while is simply opened again. One that
// fails or drops quickly means the tunnel doesn't carry it, so the phone checks every 20 seconds instead.
function openStream(l) {
  const t0 = Date.now();
  const s = server.notesStream((ev) => { if (ev === 'note') refresh(); });
  l.stream = s;
  s.done.then((why) => {
    if (live !== l || l.stream !== s) return;
    l.stream = null;
    if (why === 'ended' && Date.now() - t0 > 60000) { refresh(); openStream(l); return; }
    l.timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, POLL_MS);
  });
}
export function stopLive() {
  if (!live) return;
  live.stream?.stop(); clearInterval(live.timer);
  live = null; onChange = null;
}
let restart = null;   // the screen's redraw, kept so live updates can resume when the app comes back
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { restart = onChange; stopLive(); return; }
  refresh();                                // back in front: check once, on any screen (the Home dot shows up)
  if (restart) { const r = restart; restart = null; startLive(r); }
});
window.addEventListener('online', () => refresh());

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
    ${n.heartedAt ? '<span class="note-card__heart" aria-label="❤️">❤️</span>' : ''}
  </a>`;
}

// ---------- the notes view: the last 20, his on the left, hers on the right ----------
let drafts = {};   // reply text per note id, kept across redraws
export function renderNotes(main, go) {
  if (!server.connected()) { go('home'); return; }
  const offline = navigator.onLine === false;
  const rows = box.notes.map((n) => {
    if (n.author === 'ruby') return `<li class="msg msg--me"><p>${esc(n.text)}</p></li>`;
    return `<li class="note-item">
      <div class="msg msg--coach"><p>${esc(n.text)}<span class="note-item__time">${esc(ago(n.createdAt))}</span></p></div>
      <div class="note-item__acts">
        <button class="note-heart ${n.heartedAt ? 'is-on' : ''}" type="button" data-heart="${n.id}" aria-pressed="${!!n.heartedAt}" ${n.heartedAt || offline ? 'disabled' : ''} aria-label="${esc(t('notes.heart'))}">${n.heartedAt ? '❤️' : '🤍'}</button>
        <form class="note-reply" data-reply="${n.id}">
          <input type="text" maxlength="${MAX}" enterkeyhint="send" placeholder="${esc(t('notes.replyPh'))}" aria-label="${esc(t('notes.replyPh'))}" value="${esc(drafts[n.id] || '')}" ${offline ? 'disabled' : ''}>
          <button class="btn btn--soft" type="submit" ${offline ? 'disabled' : ''}>${t('notes.send')}</button>
        </form>
      </div>
    </li>`;
  }).join('');
  main.innerHTML = `
    <header class="topbar"><a class="back" href="#/home" aria-label="${esc(t('notes.back'))}">‹</a>
      <div><p class="eyebrow">💌</p><h1>${t('notes.title')}</h1>${offline ? `<p class="muted small">${t('notes.offline')}</p>` : ''}</div></header>
    <ol class="chat__list notes-list">${rows || `<li class="muted">${t('notes.none')}</li>`}</ol>`;
  markSeen();
  main.querySelectorAll('[data-heart]').forEach((b) => b.addEventListener('click', async () => {
    const id = Number(b.dataset.heart);
    b.disabled = true;
    const r = await server.notesHeart(id);
    if (r.ok && r.body?.note) { merge({ ok: true, body: { notes: [r.body.note], latest: box.latest, hearted: [...box.notes.filter((n) => n.heartedAt).map((n) => n.id), id] } }); }
    else { b.disabled = false; toast(t('notes.fail')); }
    if (b.isConnected) renderNotes(main, go);
  }));
  main.querySelectorAll('[data-reply]').forEach((f) => {
    const id = Number(f.dataset.reply); const input = f.querySelector('input');
    input.addEventListener('input', () => { drafts[id] = input.value; });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = input.value.trim().slice(0, MAX);
      if (!text) return;
      f.querySelectorAll('input, button').forEach((x) => { x.disabled = true; });
      const r = await server.notesReply(id, text);
      if (r.ok && r.body?.note) { delete drafts[id]; merge({ ok: true, body: { notes: [r.body.note], latest: r.body.note.id, hearted: box.notes.filter((n) => n.heartedAt).map((n) => n.id) } }); toast(t('notes.sent')); }
      else toast(r.status === 429 ? t('notes.limit') : t('notes.fail'));
      if (f.isConnected) renderNotes(main, go);
    });
  });
}

