// Peach Ass · the Coach tab: this week's check-in, a short chat, and "Ask coach" from anywhere.
// The chat is kept on the phone in her app data (last 30 messages, so it is in backups); the server keeps none.  ✍️ Claude · 2026-12-01
import { state, save, today } from './store.js';
import { t, getLang } from './i18n.js';
import { esc, exName, toast } from './ui.js';
import { princessOn } from './cheers.js';
import * as server from './server.js';

const KEEP = 30;          // messages kept on the phone
const SEND = 6;           // messages sent as history
const MAX = 500;          // characters per message

let pending = null;       // { exerciseId, screen, label } from an "Ask coach" button
let draft = '';
let waiting = false;
let asking = null;         // her question while waiting: shown, but only saved together with a real answer
let notice = null;        // the server's friendly text for a reply that isn't part of the chat (limit, budget, error)
let weeklyView = { state: 'idle', text: '' };
let goFn = null;

const chat = () => (Array.isArray(state.coachChat) ? state.coachChat : (state.coachChat = []));
const online = () => navigator.onLine !== false;

// From an exercise page or the workout screen.
export function askAbout(exerciseId, screen, go) {
  const name = exName(exerciseId);
  pending = { exerciseId, screen, label: name };
  draft = t('coach.about', { name });
  notice = null;
  go('coach');
}

export function renderCoach(main, go) {
  goFn = go;
  if (!server.connected()) {
    main.innerHTML = `${top()}<section class="card coach-empty"><p class="coach-empty__icon" aria-hidden="true">👑</p>
      <h2>${t('coach.notConnected')}</h2><p class="muted">${t('coach.notConnectedSub')}</p></section>
      ${pasteLinkHTML()}`;
    wirePasteLink(main, () => renderCoach(main, go));
    return;
  }
  if (!online()) {
    main.innerHTML = `${top()}<section class="card coach-empty"><p class="coach-empty__icon" aria-hidden="true">📶</p>
      <h2>${t('coach.offline')}</h2></section>`;
    return;
  }
  main.innerHTML = `${top()}
    ${server.serverInfo().conflict ? `<p class="card coach-conflict small"><a href="#/settings">${t('coach.conflict')}</a></p>` : ''}
    <section class="card weekly" aria-live="polite"><p class="eyebrow">${t('coach.week')}</p><div id="weekly-body">${weeklyHTML()}</div></section>
    <section class="chat" aria-label="${t('coach.chat')}">
      <ol class="chat__list" id="chat-list">${listHTML()}</ol>
    </section>
    <div class="chat__chips" role="group" aria-label="${t('coach.quick')}">
      ${['today', 'busy', 'knee', 'tired'].map((k) => `<button type="button" class="chip chip--btn" data-quick="${k}" ${waiting ? 'disabled' : ''}>${esc(t(`coach.q.${k}`))}</button>`).join('')}
    </div>
    <form class="chat__form" id="chat-form" autocomplete="off">
      ${pending ? `<p class="chat__about">${esc(t('coach.aboutTag', { name: pending.label }))} <button type="button" class="btn-text" data-act="drop-about" aria-label="${t('coach.aboutDrop')}">×</button></p>` : ''}
      <div class="chat__row">
        <textarea id="chat-in" rows="1" maxlength="${MAX}" placeholder="${t('coach.placeholder')}" aria-label="${t('coach.placeholder')}">${esc(draft)}</textarea>
        <button class="btn btn--primary chat__send" type="submit" ${waiting ? 'disabled' : ''} aria-label="${t('coach.send')}">${t('coach.send')}</button>
      </div>
      <p class="chat__count muted small" id="chat-count">${draft.length}/${MAX}</p>
      ${chat().length ? `<button type="button" class="btn-text small" data-act="clear">${t('coach.clear')}</button>` : ''}
    </form>`;
  const input = main.querySelector('#chat-in');
  const count = main.querySelector('#chat-count');
  const grow = () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 160)}px`; };
  input.addEventListener('input', () => { draft = input.value.slice(0, MAX); count.textContent = `${draft.length}/${MAX}`; grow(); });
  grow();
  main.querySelector('#chat-form').addEventListener('submit', (e) => { e.preventDefault(); send(input.value); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); } });
  main.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => send(t(`coach.q.${b.dataset.quick}`))));
  main.querySelector('[data-act="drop-about"]')?.addEventListener('click', () => { pending = null; renderCoach(main, go); });
  main.querySelector('[data-act="clear"]')?.addEventListener('click', () => { state.coachChat = []; notice = null; save(); renderCoach(main, go); });
  scrollDown(main);
  if (pending && !waiting) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  loadWeekly(main);
}

// "Paste the setup link": the way to connect the Home Screen app (it can't receive the link itself).
export function pasteLinkHTML() {
  return `<section class="card form paste-link">
    <h3>${t('srv.pasteTitle')}</h3>
    <p class="muted small">${t('srv.pasteSub')}</p>
    <textarea id="paste-link" rows="3" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://easonli05.github.io/peach-ass/#setup=…" aria-label="${t('srv.pasteTitle')}"></textarea>
    <button class="btn btn--primary" type="button" data-act="paste-link">${t('srv.pasteGo')}</button>
    <p class="small" id="paste-status" role="status"></p>
  </section>`;
}
export function wirePasteLink(root, after) {
  const box = root.querySelector('#paste-link'); const btn = root.querySelector('[data-act="paste-link"]');
  if (!box || !btn) return;
  const status = root.querySelector('#paste-status');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const ok = await server.connectFromText(box.value);
    btn.disabled = false;
    if (ok) { toast(t('srv.linked')); server.backup(); }
    if (!btn.isConnected) return;              // she moved to another screen meanwhile: leave that screen alone
    if (!ok) { if (status) status.textContent = t('srv.pasteBad'); return; }
    box.value = '';
    after();
  });
}

const top = () => `<header class="topbar"><div><h1>${t('coach.title')}</h1><p class="muted">${t('coach.sub')}</p></div></header>`;

function weeklyHTML() {
  if (weeklyView.state === 'loading') return `<p class="muted typing-line"><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span> ${t('coach.weekLoading')}</p>`;
  if (weeklyView.state === 'ok' || weeklyView.state === 'msg') return `<p class="weekly__text">${esc(weeklyView.text)}</p>`;
  if (weeklyView.state === 'fail') return `<p class="muted">${t('coach.weekFail')}</p>`;
  return '';
}

let weeklyKey = '';
async function loadWeekly(main) {
  const lang = getLang(); const princess = princessOn();
  const key = `${server.connectionId()}|${server.serverInfo().url}|${today()}|${lang}|${princess}`;
  const hit = server.cachedWeekly(lang, princess);
  if (hit) { weeklyView = { state: 'ok', text: hit.summary }; weeklyKey = key; paintWeekly(main); return; }
  if (weeklyView.state === 'loading' && weeklyKey === key) return;
  if ((weeklyView.state === 'msg' || weeklyView.state === 'fail') && weeklyKey === key) { paintWeekly(main); return; }   // not again on every redraw
  weeklyKey = key; weeklyView = { state: 'loading', text: '' }; paintWeekly(main);
  const r = await server.weekly(lang, princess);
  if (weeklyKey !== key) return;
  weeklyView = r.ok ? { state: 'ok', text: r.summary } : r.message ? { state: 'msg', text: r.message } : { state: 'fail', text: '' };
  paintWeekly(document.getElementById('main'));
}
function paintWeekly(main) { const el = main?.querySelector('#weekly-body'); if (el) el.innerHTML = weeklyHTML(); }

function bubble(m) {
  const who = m.role === 'user' ? 'me' : 'coach';
  return `<li class="msg msg--${who}"><p>${esc(m.text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>')}</p></li>`;
}
function listHTML() {
  const list = chat();
  const rows = list.map(bubble).join('');
  const hello = !list.length && !waiting ? `<li class="msg msg--coach msg--hello"><p>${esc(t(princessOn() ? 'coach.hello' : 'coach.helloPlain'))}</p></li>` : '';
  const mine = asking ? bubble({ role: 'user', text: asking }) : '';
  const typing = waiting ? `<li class="msg msg--coach msg--typing" aria-label="${t('coach.typing')}"><p><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span></p></li>` : '';
  const note = notice ? `<li class="msg msg--coach msg--note" role="status"><p>${esc(notice)}</p></li>` : '';
  return hello + rows + mine + typing + note;
}
function scrollDown(main) {
  const last = main.querySelector('#chat-list li:last-child');
  if (last && (waiting || notice || chat().length)) last.scrollIntoView({ block: 'end' });
}

async function send(raw) {
  const question = String(raw || '').trim().slice(0, MAX);
  if (!question || waiting) return;
  if (!online()) { redraw(); return; }
  const history = chat().slice(-SEND).map((m) => ({ role: m.role, text: m.text.slice(0, MAX) }));
  const context = pending ? { exerciseId: pending.exerciseId, screen: pending.screen } : null;
  const at = new Date().toISOString();
  const before = { pending };
  asking = question; waiting = true; notice = null; draft = '';
  redraw();
  const r = await server.ask({ question, history, context, lang: getLang(), princessMode: princessOn() });
  waiting = false; asking = null;
  const answer = typeof r.body?.answer === 'string' ? r.body.answer : null;
  if (r.ok && !r.stale && answer && !r.body.limited && !r.body.error) {
    chat().push({ role: 'user', text: question, at }, { role: 'coach', text: answer.slice(0, 4000), at: new Date().toISOString() });
    pending = null;
  } else {
    // Not part of the chat: her question goes back in the box, and the server's friendly text shows.
    draft = question; pending = before.pending;
    notice = answer || (r.offline ? t('coach.offline') : r.status === 401 ? t('coach.badToken') : t('coach.error'));
  }
  if (chat().length > KEEP) state.coachChat = chat().slice(-KEEP);
  save();
  redraw();
}

function redraw() {
  const main = document.getElementById('main');
  if (main && main.querySelector('#chat-form') || main?.querySelector('.coach-empty')) renderCoach(main, goFn);
}

// The tab redraws itself when the phone goes on- or offline.
document.addEventListener('peach-sync', () => redraw());
window.addEventListener('online', () => { if (weeklyView.state !== 'ok') weeklyView = { state: 'idle', text: '' }; redraw(); });
window.addEventListener('offline', () => redraw());
