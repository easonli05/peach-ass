// Peach Ass · router and screens.  ✍️ Claude · 2026-12-01
import { state, save, backupText, parseBackup, replaceAll, resetAll, today } from './store.js';
import { wgerViewHTML, wgerDescHTML } from './ui.js';
import { data, esc, demoHTML, startDemos, stepsHTML, moreDetailHTML, exName, regionOf, toast, keepAwake, applyLang, exerciseVideos, regionTips, videoButtonsHTML, tipsHTML, creator } from './ui.js';
import { t, setLang, getLang, locale, quote } from './i18n.js';
import { cheerOfTheDay, princessOn } from './cheers.js';
import { renderBodyMap } from './bodymap.js';
import { renderSession, planForToday, buildFromRegions, openToday, addToToday, hasOpenWorkout, requestFinish, coachLine, stopTimers, sessionLabel } from './session.js';
import { renderProgress, thisWeek, weeklyStreak, readyRegions } from './progress.js';
import { renderCoach, askAbout, pasteLinkHTML, wirePasteLink } from './coach.js';
import * as server from './server.js';
// The app's release, shown in Settings → About. In this file on purpose, so the label always comes with the code it
// names. Change it together with VERSION in sw.js (same number) on every release.  ✍️ Claude · 2026-12-02
const APP_VERSION = 'v40';
import { noteCardHTML, renderNotes, startLive, stopLive, refresh as refreshNotes, paintDot, markSeen, latestNote } from './notes.js';

const main = document.getElementById('main');
const tabs = document.getElementById('tabs');

// ---------- router (hash: #/home, #/map, #/muscle/glutes, #/exercise/<id>, #/session, #/progress, #/settings) ----------
let current = '';
// A new version took over while the app was open (see "Updates" in the service worker setup below): the page reloads
// into it at the next safe moment, never during a workout, the coach, onboarding, settings or while she types.
// ✍️ Claude · 2026-12-01
let updateReady = false;
const RELOAD_OK = new Set(['home', 'map', 'muscle', 'exercise', 'progress', 'notes']);
function reloadForUpdate(name) {
  if (!updateReady || !RELOAD_OK.has(name)) return false;
  const el = document.activeElement;
  if (el && el.matches?.('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) return false;
  // Never a reload loop: at most one per 30 s. If the guard can't be read or saved, no automatic reload at all.
  try { if (Date.now() - Number(sessionStorage.getItem('peach-ass-reloaded') || 0) < 30000) return false; sessionStorage.setItem('peach-ass-reloaded', String(Date.now())); } catch (_) { return false; }
  updateReady = false;
  location.reload();
  return true;
}
let shown = '';   // the screen render() actually drew (onboarding or a workout can override the hash)
// Saving can fail (storage full, private mode). It used to fail silently; now she's told, at most once a minute
// (Audrey's review, #71). Her data stays in memory, so a later save can still succeed.
// Every failure shows it again (an immediate retry that fails is shown too); while it's up, other toasts wait.
window.addEventListener('peach-save-failed', () => { toast(t('save.failed'), 6000, { priority: true }); });
// Princess lock changed (Queue #70): redraw now on a calm screen or Settings (not while she types); during a workout,
// the coach or onboarding it applies from the next screen she moves to. Checked again when the app comes back to the
// front or online.  ✍️ Claude · 2026-12-02
// A change that arrives while she's typing waits for the field to lose focus, then redraws (once).
let lockRedrawPending = false;
const typing = () => document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"], [contenteditable=""]');
function redrawForLock() {
  if (!(RELOAD_OK.has(shown) || shown === 'settings')) return;
  if (typing()) { lockRedrawPending = true; return; }
  lockRedrawPending = false;
  render();
}
server.onSettings(redrawForLock);
document.addEventListener('focusout', () => { if (lockRedrawPending) setTimeout(() => { if (lockRedrawPending) redrawForLock(); }, 0); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') server.refreshSettings(); });
window.addEventListener('online', () => server.refreshSettings());
const routeName = () => shown;
function routeFromHash() { return window.PEACH_PREVIEW ? (current || 'home') : ((location.hash || '').replace(/^#\/?/, '') || 'home'); }

export function go(path) {
  current = path;
  if (!window.PEACH_PREVIEW) { try { if (routeFromHash() !== path) location.hash = `#/${path}`; } catch (_) { /* ignore */ } }
  render();
}
// In-app links. The real app keeps them in the address hash (so Back works); the preview keeps routes in memory.
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#/"]');
  if (!a || !window.PEACH_PREVIEW) return;
  e.preventDefault();
  go(a.getAttribute('href').slice(2));
});
window.addEventListener('hashchange', () => { const r = routeFromHash(); if (r !== current) { current = r; render(); } });

function render() {
  stopTimers();
  stopLive();
  let path = current || routeFromHash();
  if (!state.onboarded) path = 'welcome';
  else if (sessionLock && staleHours() && path.startsWith('session')) path = 'home';   // app opened on an old workout: ask first
  else if (state.active && !path.startsWith('session') && path !== 'settings' && sessionLock && !staleHours()) path = 'session';
  sessionLock = false;
  const [name, arg] = path.split('/');
  if (reloadForUpdate(name)) return;   // moving to a calm screen: load the new version there instead
  const screen = SCREENS[name] || SCREENS.home;
  shown = SCREENS[name] ? name : 'home';
  if (shown !== 'session') keepAwake(false);   // the screen stays on only on the workout screen
  if (shown !== 'settings') { pendingImport = null; importErr = ''; pasteDraft = null; importSeq++; }   // leaving Settings forgets a waiting import, its error and any file still being read
  tabs.hidden = name === 'welcome' || name === 'session';
  tabs.querySelectorAll('a').forEach((a) => {
    a.setAttribute('aria-current', a.dataset.tab === tabFor(name) ? 'page' : 'false');
    const label = a.querySelector('[data-label]'); if (label) label.textContent = t(`tab.${a.dataset.tab}`);
  });
  paintDot();
  main.scrollTop = 0;
  screen(arg ? decodeURIComponent(arg) : undefined);
  main.focus({ preventScroll: true });
}
let sessionLock = true;   // on app open, jump straight back into an unfinished workout (unless it's been open 6+ h)
// Hours today's workout has been open, if more than 6 (Home then asks whether to finish it).
function staleHours() {
  const a = state.active;
  if (!a || a.stage === 'summary') return 0;
  const h = (Date.now() - Date.parse(a.startedAt)) / 3600000;
  return h > 6 ? Math.floor(h) : 0;
}
const tabFor = (n) => ({ map: 'map', muscle: 'map', exercise: 'map', progress: 'progress', coach: 'coach', settings: 'settings' }[n] || 'home');   // notes → home

// ---------- screens ----------
const SCREENS = {
  welcome: () => onboarding(),
  home: () => home(),
  map: () => renderBodyMap(main, go),
  muscle: (id) => muscle(id),
  exercise: (id) => exercise(id),
  session: () => renderSession(main, go),
  start: () => { if (!hasOpenWorkout()) openToday(planForToday()); go('session'); },
  build: () => {
    if (state.selected.length) openToday(buildFromRegions(state.selected));
    go(state.active ? 'session' : 'map');
  },
  progress: () => renderProgress(main),
  coach: () => renderCoach(main, go),
  notes: () => {
    renderNotes(main, go);
    startLive(() => { if (current === 'notes') renderNotes(main, go); });   // a new or deleted note redraws the view
  },
  settings: () => settings(),
};

function greeting() {
  const h = new Date().getHours();
  // 5:00–11:59 morning, 12:00–17:59 hi, 18:00–4:59 evening (never "good morning" at 2 a.m.)
  return h >= 5 && h < 12 ? t('home.morning') : h >= 12 && h < 18 ? t('home.hi') : t('home.evening');
}

function home() {
  const wk = thisWeek();
  const streak = weeklyStreak();
  const last = state.sessions[state.sessions.length - 1];
  const plan = planForToday();
  const favs = state.favourites.filter((id) => data.cards.exercises[id]);
  const lastTxt = last
    ? `${esc(sessionLabel(last))} · ${new Date(last.startedAt).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })}`
    : t('home.lastNone');
  const pips = Array.from({ length: wk.goal }, (_, i) => `<span class="pip ${i < wk.done ? 'pip--on' : ''}"></span>`).join('');
  const cheer = wk.done >= wk.goal ? t('home.cheer.hit') : wk.done === 0 ? t('home.cheer.zero') : t('home.cheer.going');
  main.innerHTML = `
    ${welcomeBack(last)}
    <header class="hello">
      <p class="eyebrow">${greeting()}</p>
      <h1>${esc(princessOn() ? t('home.name', { name: state.profile.name || '' }) : (state.profile.name || t('home.there')))} 🍑</h1>
      <div class="week"><div class="pips" aria-hidden="true">${pips}</div>
        <p>${t('home.week', { done: Math.min(wk.done, 99), goal: wk.goal })} ${cheer}</p></div>
    </header>
    ${noteCardHTML()}
    ${hasOpenWorkout() ? openCard() : recCard()}
    ${hasOpenWorkout() ? '' : `
    <a class="bigbtn bigbtn--main" href="#/start">
      <span class="bigbtn__icon" aria-hidden="true">▶</span>
      <span><b>${t('home.start')}</b><small>${esc(t('home.today', { label: plan.label, n: plan.ids.length }))}</small></span>
    </a>`}
    <a class="bigbtn" href="#/map">
      <span class="bigbtn__icon" aria-hidden="true">✋</span>
      <span><b>${t('home.choose')}</b><small>${t('home.chooseSub')}</small></span>
    </a>
    <section class="mini">
      <div class="card mini__card"><p class="eyebrow">${t('home.last')}</p><p>${lastTxt}</p></div>
      <div class="card mini__card"><p class="eyebrow">${t('home.streak')}</p><p><b class="big">${streak}</b> ${t('home.weeks', { n: streak })}</p></div>
    </section>
    ${favs.length ? `<section class="card"><h3>${t('home.favs')}</h3><ul class="plain-list links">${favs.map((id) => `<li><a href="#/exercise/${esc(id)}">${esc(exName(id))}</a></li>`).join('')}</ul></section>` : ''}`;
  if (latestNote() && server.connected()) markSeen();
  startLive(updateNoteCard);
  main.querySelector('[data-rec]')?.addEventListener('click', (e) => {
    openToday(buildFromRegions(e.currentTarget.dataset.rec.split(','), null, { topUp: false }));
    go('session');
  });
  main.querySelector('[data-stale="finish"]')?.addEventListener('click', () => { requestFinish(state.active); save(); go('session'); });
  main.querySelector('[data-stale="discard"]')?.addEventListener('click', () => {
    if (state.active?.items.some((it) => it.sets.length)) return;   // only an empty workout can be thrown away
    state.active = null; save(); toast(t('today.closed')); home();
  });
}

// 留言板: swap in the newest note from Eason without redrawing the rest of Home.
function updateNoteCard() {
  if ((current || routeFromHash()) !== 'home' || !main.querySelector('.hello')) return;
  const html = noteCardHTML();
  const el = main.querySelector('.note-card');
  if (el) { if (html) el.outerHTML = html; else el.remove(); }
  else if (html) main.querySelector('.hello').insertAdjacentHTML('afterend', html);
  if (html) markSeen();
}

// Today's workout is open: continue it, or, after 6 hours, finish it (or discard it if nothing was logged).
function openCard() {
  const a = state.active;
  const sets = a.items.reduce((n, it) => n + it.sets.length, 0);
  const stale = staleHours();
  if (stale) {
    return `<section class="card confirm stale">
      <p><b>${t('stale.q')}</b></p><p class="muted">${esc(t('stale.sub', { h: stale }))}</p>
      ${sets ? `<button class="btn btn--primary" data-stale="finish">${t('stale.finish')}</button>`
        : `<button class="btn" data-stale="discard">${t('stale.discard')}</button>`}
    </section>`;
  }
  return `<a class="bigbtn bigbtn--main" href="#/session">
      <span class="bigbtn__icon" aria-hidden="true">▶</span>
      <span><b>${t('today.continue')}</b><small>${esc(t('today.continueSub', { n: a.items.length, s: sets }))}</small></span>
    </a>`;
}

// 公主 mode: a warm welcome when her last workout was 7+ days ago (nothing while a workout is open).
function welcomeBack(last) {
  if (!last || hasOpenWorkout()) return '';
  const when = Date.parse(last.endedAt || last.startedAt);
  if (isNaN(when) || Date.now() - when < 7 * 86400000) return '';
  const line = cheerOfTheDay('welcomeBack');
  return line ? `<p class="flash" role="status">${esc(line)}</p>` : '';
}

// "Ready today" card: up to 3 recovered regions, one tap to build a workout from them.
function recCard() {
  const ready = readyRegions(3);
  if (!ready.length) return `<section class="card rec-card"><p class="rec-card__none">${esc(cheerOfTheDay('restDay') || t('home.recNone'))}</p></section>`;
  const list = ready.map((r) => r.label.replace(' 🍑', '')).join(t('home.recSep'));
  return `<section class="card rec-card">
    <p class="rec-card__title"><i class="bm__dot bm__dot--ready" aria-hidden="true"></i>${esc(t('home.rec', { list }))}</p>
    <button class="btn btn--soft" type="button" data-rec="${ready.map((r) => r.id).join(',')}">${t('home.recGo')}</button>
  </section>`;
}

function exCard(id) {
  const card = data.cards.exercises[id];
  const db = data.db.get(id);
  const fav = state.favourites.includes(id);
  return `
    <li class="excard">
      <a href="#/exercise/${esc(id)}" class="excard__link">
        <img class="thumb" src="data/thumbs/${esc(id)}.svg" data-fallback="${esc(db?.images?.[0] || '')}" alt="${esc(card.name)}" width="96" height="96" loading="lazy" decoding="async">
        <span class="excard__body"><b>${esc(card.name)}</b><span class="chip chip--small">${esc(card.chip)}</span></span>
      </a>
      <div class="excard__acts">
        <button class="excard__add" data-add="${esc(id)}" aria-label="${esc(t('today.addOne', { name: card.name }))}">＋</button>
        <button class="heart ${fav ? 'heart--on' : ''}" data-fav="${esc(id)}" aria-pressed="${fav}" aria-label="${fav ? t('fav.remove') : t('fav.save')}">${fav ? '♥' : '♡'}</button>
      </div>
    </li>`;
}

function wireFavs(root, rerender) {
  root.querySelectorAll('[data-fav]').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault();
    const id = b.dataset.fav; const i = state.favourites.indexOf(id);
    if (i >= 0) state.favourites.splice(i, 1); else { state.favourites.push(id); toast(t('fav.saved')); }
    save(); rerender();
  }));
}

function muscle(id) {
  const r = data.cards.regions.find((x) => x.id === id);
  if (!r) return go('map');
  main.innerHTML = `
    <header class="topbar"><a class="back" href="#/map" aria-label="${t('muscle.backTo')}">‹</a>
      <div><p class="eyebrow">${r.side === 'front' ? t('muscle.front') : t('muscle.back')}</p><h1>${esc(r.label)}</h1>
      <p class="muted">${t('muscle.count', { n: r.exercises.length })}</p></div></header>
    <ul class="exlist">${r.exercises.map(exCard).join('')}</ul>
    ${tipsHTML(regionTips(r.id))}
    <button class="btn btn--primary btn--big" data-act="add-today">${t('today.add')}</button>
    ${state.selected.length ? `<button class="btn btn--primary btn--big" data-act="build">${t('muscle.build', { n: state.selected.length })}</button>` : ''}`;
  wireFavs(main, () => muscle(id));
  main.querySelector('[data-act="add-today"]').addEventListener('click', () => {
    const how = openToday({ label: r.label, ids: r.exercises, regionIds: [r.id] });
    if (how === 'added') toast(t('today.added'));
    go('session');
  });
  main.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault();
    const ex = b.dataset.add;
    const how = openToday({ label: r.label, ids: [ex], regionIds: [r.id] }, { jump: ex });
    if (how === 'added') toast(t('today.added'));
    go('session');
  }));
  main.querySelector('[data-act="build"]')?.addEventListener('click', () => go('build'));
}

function exercise(id) {
  const card = data.cards.exercises[id];
  if (!card) return go('map');
  const db = data.db.get(id);
  const r = regionOf(id);
  const fav = state.favourites.includes(id);
  main.innerHTML = `
    <header class="topbar"><a class="back" href="#/muscle/${r.id}" aria-label="${esc(t('ex.backTo', { name: r.label }))}">‹</a>
      <div><p class="eyebrow">${esc(r.label)} · ${esc(card.chip)}</p><h1>${esc(card.name)}</h1></div>
      <button class="heart ${fav ? 'heart--on' : ''}" data-fav="${esc(id)}" aria-pressed="${fav}" aria-label="${fav ? t('fav.remove') : t('fav.save')}">${fav ? '♥' : '♡'}</button></header>
    ${demoHTML(db?.images, card.name)}
    ${wgerViewHTML(id, card.name)}
    <p class="coach"><span aria-hidden="true">🍑</span> ${esc(coachLine(id))}</p>
    ${stepsHTML(card, card.name)}
    ${videoButtonsHTML(exerciseVideos(id))}
    <section class="card cues"><h3>${t('ex.remember')}</h3><ul class="chips">${card.cues.map((c) => `<li class="chip">${quote(esc(c))}</li>`).join('')}</ul></section>
    <p class="hint">${esc(card.startHint)}</p>
    <button class="btn btn--soft ask-coach" type="button" data-act="ask-coach">${t('coach.ask')}</button>
    ${hasOpenWorkout() ? `<button class="btn btn--primary btn--big" data-act="now">${t('today.add')}</button>`
    : `<button class="btn btn--primary btn--big" data-act="now">${t('ex.now')}</button>
    <p class="muted small center">${t('ex.nowSub')}</p>`}
    ${moreDetailHTML(db, card)}
    ${wgerDescHTML(id)}`;
  startDemos(main);
  wireFavs(main, () => exercise(id));
  main.querySelector('[data-act="ask-coach"]')?.addEventListener('click', () => askAbout(id, 'exercise', go));
  main.querySelector('[data-act="now"]')?.addEventListener('click', () => {
    const how = openToday({ label: r.label, ids: [id], regionIds: [r.id] }, { jump: id });
    if (how === 'added') toast(t('today.added'));
    go('session');
  });
}

// ---------- onboarding ----------
let ob = { step: 0, name: '', goal: '', days: 3 };
function onboarding() {
  const steps = [
    () => `
      <div class="seg seg--lang" role="group" aria-label="${t('ob.lang')}">
        <button aria-pressed="${getLang() === 'zh'}" data-lang="zh" lang="zh-Hant">中文</button>
        <button aria-pressed="${getLang() === 'en'}" data-lang="en" lang="en">English</button>
      </div>
      <picture class="brand"><source srcset="icons/logo-dark.png" media="(prefers-color-scheme: dark)"><img src="icons/logo.png" alt="Peach Ass" width="600" height="141"></picture>
      <h1>${t('ob.hi')}</h1>
      <p class="lead">${t('ob.hiSub')}</p>
      <label class="field"><span>${t('ob.name')}</span><input id="ob-name" type="text" autocomplete="given-name" value="${esc(ob.name)}" placeholder="${t('ob.name')}"></label>
      ${server.connected() ? `<button class="btn btn--soft" type="button" data-ob="restore">${t('srv.restore')}</button><p class="muted small">${t('srv.restoreNew')}</p>` : ''}`,
    () => `
      <h1>${t('ob.goal')}</h1>
      <p class="lead">${t('ob.goalSub')}</p>
      <div class="choices">${GOALS.map((g) =>
        `<button class="choice ${ob.goal === g ? 'is-on' : ''}" aria-pressed="${ob.goal === g}" data-goal="${g}"><b>${t(`goal.${g}`)}</b><small>${t(`goal.${g}.s`)}</small></button>`).join('')}</div>`,
    () => `
      <h1>${t('ob.days')}</h1>
      <p class="lead">${t('ob.daysSub')}</p>
      <div class="choices choices--row">${[2, 3, 4].map((d) => `<button class="choice ${ob.days === d ? 'is-on' : ''}" aria-pressed="${ob.days === d}" data-days="${d}"><b class="big">${d}</b><small>${t('ob.daysWord')}</small></button>`).join('')}</div>`,
    () => `
      <div class="ob__art" aria-hidden="true">💛</div>
      <h1>${t('ob.note')}</h1>
      <p class="lead safety">${t('ob.safety')}</p>
      <p class="muted">${t('ob.safetySub')}</p>`,
  ];
  const last = ob.step === steps.length - 1;
  main.innerHTML = `
    <section class="ob">
      <div class="ob__dots" aria-label="${t('ob.step', { n: ob.step + 1, of: steps.length })}">${steps.map((_, i) => `<span class="${i <= ob.step ? 'on' : ''}"></span>`).join('')}</div>
      ${steps[ob.step]()}
      <div class="ob__nav">
        ${ob.step > 0 ? `<button class="btn" data-ob="back">${t('ob.back')}</button>` : ''}
        <button class="btn btn--primary btn--big" data-ob="next">${last ? t('ob.go') : t('ob.next')}</button>
      </div>
      ${window.PEACH_PREVIEW && last ? `<button class="btn-text" data-ob="sample">${t('ob.sample')}</button>` : ''}
    </section>`;
  const nameIn = main.querySelector('#ob-name');
  nameIn?.addEventListener('input', () => { ob.name = nameIn.value; });
  main.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { changeLang(b.dataset.lang); onboarding(); }));
  main.querySelectorAll('[data-goal]').forEach((b) => b.addEventListener('click', () => { ob.goal = b.dataset.goal; onboarding(); }));
  main.querySelectorAll('[data-days]').forEach((b) => b.addEventListener('click', () => { ob.days = Number(b.dataset.days); onboarding(); }));
  main.querySelector('[data-ob="back"]')?.addEventListener('click', () => { ob.step--; onboarding(); });
  const finishOb = () => {
    Object.assign(state.profile, { name: ob.name.trim(), goal: ob.goal || 'General fitness', days: ob.days });
    state.onboarded = true; save(); go('home');
  };
  main.querySelector('[data-ob="next"]').addEventListener('click', () => {
    if (ob.step === 0 && !ob.name.trim()) { nameIn.focus(); toast(t('ob.needName')); return; }
    if (ob.step === 1 && !ob.goal) { toast(t('ob.needGoal')); return; }
    if (last) finishOb(); else { ob.step++; onboarding(); }
  });
  main.querySelector('[data-ob="sample"]')?.addEventListener('click', () => { fillSample(); finishOb(); });
  main.querySelector('[data-ob="restore"]')?.addEventListener('click', () => restoreFromServer());
}

function offlineStatus() {
  if (window.PEACH_PREVIEW) return t('off.preview');
  if (swState === 'ready' && photos) {
    if (photos.filling && photos.have < photos.total) return `${t('off.photos', photos)} · ${t('off.fetching')}`;
    return t('off.photos', photos);
  }
  return t(`off.${swState}`);
}
function showFillButton() { return !window.PEACH_PREVIEW && swState === 'ready' && photos && photos.have < photos.total && !photos.filling; }

const GOALS = ['Tone up', 'Get stronger', 'General fitness'];

function changeLang(l) {
  state.profile.lang = l === 'en' ? 'en' : 'zh';
  setLang(state.profile.lang);
  applyLang(state.profile.lang);
  return save();
}
function showOfflineStatus() {
  const el = document.getElementById('offline-status'); if (el) el.textContent = offlineStatus();
  const btn = document.getElementById('photo-fill'); if (btn) btn.hidden = !showFillButton();
}

// ---------- settings ----------
let resetStep = 0;
let pendingImport = null;   // a checked backup waiting for her "replace" (Settings)
let importSeq = 0;          // the latest import she started; older file reads are ignored
let importErr = '';         // why the latest import failed, shown in Settings
let pasteDraft = null;      // pasted backup text kept (and its panel open) until it imports or she leaves Settings
function settings() {
  const p = state.profile;
  const opt = (v, cur, label = v) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${label}</option>`;
  main.innerHTML = `
    <header class="topbar"><div><h1>${t('set.title2')}</h1></div></header>
    <section class="card form">
      <label class="field"><span>${t('set.lang')}</span><select id="s-lang">${opt('zh', p.lang, '繁體中文')}${opt('en', p.lang, 'English')}</select></label>
      <label class="field"><span>${t('set.name')}</span><input id="s-name" type="text" value="${esc(p.name)}" autocomplete="given-name"></label>
      <label class="field"><span>${t('set.goal')}</span><select id="s-goal">${GOALS.map((g) => opt(g, p.goal, t(`goal.${g}`))).join('')}</select></label>
      <label class="field"><span>${t('set.days')}</span><select id="s-days">${[2, 3, 4].map((d) => opt(d, p.days)).join('')}</select></label>
      <label class="field"><span>${t('set.rest')}</span><select id="s-rest">${[45, 60, 75, 90, 120].map((s) => opt(s, p.rest, t('set.restOpt', { n: s }))).join('')}</select></label>
      <label class="field"><span>${t('set.units')}</span><select id="s-units">${opt('kg', p.units, t('set.kg'))}${opt('lb', p.units, t('set.lb'))}</select></label>
      ${server.princessLocked() ? '' : `<label class="switch" for="s-princess"><span><b>${t('set.princess')}</b><small>${t('set.princessSub')}</small></span>
        <input id="s-princess" type="checkbox" role="switch" ${princessOn() ? 'checked' : ''}><span class="switch__ui" aria-hidden="true"></span></label>`}
    </section>
    ${coachCardHTML()}
    <section class="card">
      <h3>${t('set.backup')}</h3>
      <p class="muted small">${t('set.backupSub')}</p>
      <div class="stack">
        <button class="btn" data-act="export">${t('set.export')}</button>
        <button class="btn btn--soft" data-act="copy">${t('set.copy')}</button>
        <label class="btn btn--soft file-btn" for="s-file">${t('set.importFile')}<input id="s-file" type="file" accept="application/json,.json"></label>
        ${importErr ? `<p class="set-err" id="import-err" role="alert">${esc(importErr)}</p>` : ''}
        ${pendingImport ? `<div class="confirm" id="import-confirm" role="alert"><p><b>${t('set.importAsk', { now: state.sessions.length + (state.active ? 1 : 0), then: pendingImport.sessions.length })}</b></p>
          <div class="row"><button class="btn btn--danger" data-act="import-yes">${t('set.importYes')}</button><button class="btn" data-act="import-no">${t('set.cancel')}</button></div></div>` : ''}
        <details class="more"${pasteDraft != null ? ' open' : ''}><summary>${t('set.pasteOpen')}</summary>
          <textarea id="s-paste" rows="4" placeholder="${t('set.pastePh')}">${pasteDraft != null ? esc(pasteDraft) : ''}</textarea>
          <button class="btn" data-act="paste">${t('set.paste')}</button></details>
      </div>
    </section>
    <section class="card">
      <h3>${t('set.over')}</h3>
      ${resetStep === 0 ? `<button class="btn btn--danger" data-act="reset">${t('set.reset')}</button>` : ''}
      ${resetStep === 1 ? `<p><b>${t('set.reset1')}</b></p><div class="row"><button class="btn btn--danger" data-act="reset">${t('set.reset1y')}</button><button class="btn" data-act="reset-cancel">${t('set.cancel')}</button></div>` : ''}
      ${resetStep === 2 ? `<p>${t('set.reset2')}</p><div class="row"><button class="btn btn--danger" data-act="reset">${t('set.reset2y')}</button><button class="btn" data-act="reset-cancel">${t('set.keep')}</button></div>` : ''}
    </section>
    ${window.PEACH_PREVIEW ? `<section class="card"><h3>${t('set.preview')}</h3><p class="muted small">${t('set.previewSub')}</p><button class="btn btn--soft" data-act="sample">${t('set.sample')}</button></section>` : ''}
    <section class="card about">
      <h3>${t('set.about')}</h3>
      <picture class="brand brand--small"><source srcset="icons/logo-dark.png" media="(prefers-color-scheme: dark)"><img src="icons/logo.png" alt="Peach Ass" width="600" height="141"></picture>
      <p>${t('set.about1')}</p>
      <p class="small">${t('set.about2')}</p>
      <p class="small">${t('credit.ai')}</p>
      <p class="small">${t('credit.wger', { link: '<a href="https://wger.de" target="_blank" rel="noopener">wger.de</a>' })}</p>
      <p class="small">${t('credit.rbh', { link: '<a href="https://github.com/giavinh79/react-body-highlighter" target="_blank" rel="noopener">react-body-highlighter</a>' })}</p>
      ${creator() ? `<p class="small">${t('vid.credit', { handle: `<a href="${esc(creator().profile)}" target="_blank" rel="noopener">${esc(creator().handle)}</a>` })}</p>` : ''}
      <p class="small" id="offline-status">${offlineStatus()}</p>
      <p class="small muted" id="app-version">${t('set.version', { v: APP_VERSION })}</p>
      <button class="btn btn--soft" id="photo-fill" type="button" ${showFillButton() ? '' : 'hidden'}>${t('off.fill')}</button>
      <p class="small muted">${t('set.about3')}</p>
    </section>`;

  const bind = (id, key, fn = (v) => v) => main.querySelector(id).addEventListener('change', (e) => { p[key] = fn(e.target.value); if (save()) toast(t('set.saved')); });
  main.querySelector('#s-name').addEventListener('change', (e) => { p.name = e.target.value.trim(); if (save()) toast(t('set.saved')); });
  main.querySelector('#s-lang').addEventListener('change', (e) => { const ok = changeLang(e.target.value); render(); if (ok) toast(t('set.saved')); });
  bind('#s-goal', 'goal'); bind('#s-days', 'days', Number); bind('#s-rest', 'rest', Number); bind('#s-units', 'units');
  main.querySelector('#s-princess')?.addEventListener('change', (e) => {
    if (server.princessLocked()) { settings(); return; }   // locked since this screen was drawn: nothing is saved
    p.princess = e.target.checked; if (save()) toast(t('set.saved')); settings();
  });

  const act = (a, fn) => main.querySelector(`[data-act="${a}"]`)?.addEventListener('click', fn);
  act('export', () => {
    try {
      const blob = new Blob([backupText()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement('a'), { href: url, download: `peach-ass-backup-${today()}.json` });
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(t('set.exported'));
    } catch (_) { toast(t('set.exportFail')); }
  });
  act('copy', async () => {
    try { await navigator.clipboard.writeText(backupText()); toast(t('set.copied')); }
    catch (_) { const box = main.querySelector('#s-paste'); box.closest('details').open = true; box.value = backupText(); box.select(); toast(t('set.copyFail')); }
  });
  // Importing replaces everything on this phone, so it always asks first and says how many workouts would be replaced
  // (Audrey's review and Codex, #71). Settings is only reachable on a phone that's set up, so there is always something
  // (at least her name and settings) to lose. Import errors show inside Settings, not only as a toast.
  // replaceAll() puts the old data back and throws if the write fails: the waiting backup and the pasted text are
  // cleared only after it succeeds, so she can try again (Codex, #71).
  const finishImport = (data) => { replaceAll(data); pendingImport = null; importErr = ''; pasteDraft = null; changeLang(state.profile.lang); toast(t('set.imported')); go('home'); };
  const importFailed = (msg) => { importErr = msg; settings(); main.querySelector('#import-err')?.scrollIntoView({ block: 'center' }); };
  const doImport = (text) => {
    // A new import replaces any backup still waiting for "replace": a failed attempt never leaves the old one armed.
    pendingImport = null; importErr = '';
    let parsed;
    try { parsed = parseBackup(text); } catch (err) { importFailed(err.message); return; }
    pendingImport = parsed; settings();
    main.querySelector('#import-confirm')?.scrollIntoView({ block: 'center' });
  };
  act('import-yes', () => { try { if (pendingImport) finishImport(pendingImport); } catch (err) { importFailed(err.message); } });   // the backup stays waiting, so 取代 can be tried again
  act('import-no', () => { pendingImport = null; settings(); });
  // A file read that finishes after she has left Settings, or after she started another import, is ignored (Codex, #71).
  main.querySelector('#s-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const my = ++importSeq;
    if (pendingImport || importErr) { pendingImport = null; importErr = ''; settings(); }   // a new file: the earlier waiting backup is dropped
    let text; try { text = await f.text(); } catch (_) { if (my === importSeq && shown === 'settings') importFailed(t('set.readFail')); return; }
    if (my !== importSeq || shown !== 'settings') return;
    doImport(text);
  });
  act('paste', () => { importSeq++; pasteDraft = main.querySelector('#s-paste').value; doImport(pasteDraft); });
  act('reset', () => {
    resetStep++;
    if (resetStep >= 3) { resetStep = 0; try { resetAll(); } catch (err) { toast(err.message); settings(); return; } ob = { step: 0, name: '', goal: '', days: 3 }; changeLang(state.profile.lang); toast(t('set.didReset')); go('welcome'); return; }
    settings();
  });
  act('reset-cancel', () => { resetStep = 0; settings(); });
  wireCoachCard();
  main.querySelector('#photo-fill')?.addEventListener('click', () => {
    if (!navigator.onLine) { toast(t('off.needNet')); return; }
    tellWorker('fill');
    if (photos) photos.filling = true;
    showOfflineStatus();
  });
  tellWorker('status');
  act('sample', () => { fillSample(); toast(t('set.sampled')); go('progress'); });
}

// ---------- connect coach (Eason's server) ----------
let srvStatus = '';            // the status line under the connect card
let srvBusy = false;
let restoreAsk = false;        // restore replaces this phone's data: one extra tap to confirm
function coachCardHTML() {
  const info = server.serverInfo();
  const when = info.lastSyncAt ? new Date(info.lastSyncAt).toLocaleString(locale(), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : null;
  if (!server.connected()) {
    return `${pasteLinkHTML()}<section class="card form" id="srv-card">
      <h3>${t('srv.title')}</h3>
      <p class="muted small">${t('srv.sub')}</p>
      <label class="field"><span>${t('srv.url')}</span><input id="srv-url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://…"></label>
      <label class="field"><span>${t('srv.token')}</span><input id="srv-token" type="password" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="pa_…"></label>
      <button class="btn btn--primary" type="button" data-srv="save" ${srvBusy ? 'disabled' : ''}>${t('srv.test')}</button>
      <p class="small" id="srv-status" role="status">${esc(srvStatus)}</p>
    </section>`;
  }
  const empty = !state.sessions.length;
  return `<section class="card" id="srv-card">
    <h3>${t('srv.title')}</h3>
    <p><b>${t('srv.connected')}</b> <span class="muted small">${esc(info.url.replace(/^https?:\/\//, ''))}</span></p>
    <p class="muted small">${when ? esc(t('srv.lastSync', { when })) : t('srv.never')}${info.dirty && !info.conflict ? ` · ${t('srv.pending')}` : ''}</p>
    ${info.conflict ? `<div class="confirm"><p><b>${t(info.conflictInfo?.kind === 'first' ? 'srv.conflictFirst' : 'srv.conflict')}</b></p>
      ${info.conflictInfo ? `<p class="small">${esc(t('srv.copies', { s: info.conflictInfo.server.workouts, sl: info.conflictInfo.server.last || '–', p: info.conflictInfo.phone.workouts, pl: info.conflictInfo.phone.last || '–' }))}</p>` : ''}
      <p class="muted small">${t('srv.conflictSub')}</p>
      <div class="row"><button class="btn btn--primary" data-srv="restore-yes">${t('srv.useServer')}</button><button class="btn" data-srv="keep-mine">${t('srv.keepMine')}</button></div></div>` : ''}
    <div class="stack">
      <button class="btn btn--soft" type="button" data-srv="test" ${srvBusy ? 'disabled' : ''}>${t('srv.testAgain')}</button>
      <button class="btn btn--soft" type="button" data-srv="backup" ${srvBusy ? 'disabled' : ''}>${t('srv.backupNow')}</button>
      ${restoreAsk && !empty ? `<div class="confirm"><p><b>${t('srv.restoreQ')}</b></p><div class="row"><button class="btn btn--danger" data-srv="restore-yes">${t('srv.restoreYes')}</button><button class="btn" data-srv="restore-no">${t('set.cancel')}</button></div></div>`
        : `<button class="btn ${empty ? 'btn--primary' : 'btn--soft'}" type="button" data-srv="restore" ${srvBusy ? 'disabled' : ''}>${t('srv.restore')}</button>`}
      <button class="btn-text" type="button" data-srv="disconnect">${t('srv.disconnect')}</button>
    </div>
    <p class="small" id="srv-status" role="status">${esc(srvStatus)}</p>
  </section>`;
}
function redrawCoachCard() {
  const el = document.getElementById('srv-card'); if (!el) return;
  if (el.previousElementSibling?.classList.contains('paste-link')) el.previousElementSibling.remove();   // redrawn below
  el.outerHTML = coachCardHTML(); wireCoachCard();
}
document.addEventListener('peach-sync', () => { if (!srvBusy) redrawCoachCard(); });
function setStatus(s) { srvStatus = s; const el = document.getElementById('srv-status'); if (el) el.textContent = s; }
async function runTest() {
  srvBusy = true; setStatus(t('srv.testing')); redrawCoachCard();
  const r = await server.testConnection();
  srvBusy = false;
  srvStatus = r.ok ? t('srv.ok', { spent: (r.usage?.estimatedSpendUsd ?? 0).toFixed(2), budget: r.usage?.budgetUsd ?? '?' }) : t(`srv.fail.${r.why}`);
  redrawCoachCard();
  return r.ok;
}
async function restoreFromServer() {
  srvBusy = true; setStatus(t('srv.restoring'));
  try {
    const r = await server.restore();
    if (r.ok) { changeLang(state.profile.lang); srvStatus = ''; restoreAsk = false; toast(t('srv.restored')); srvBusy = false; go(state.onboarded ? 'home' : 'welcome'); return; }
    if (r.changed) { srvBusy = false; restoreAsk = true; srvStatus = t('srv.changed'); redrawCoachCard(); return; }
    srvStatus = r.empty ? t('srv.nothing') : r.offline ? t('srv.fail.unreachable') : r.status === 401 ? t('srv.fail.token') : t('srv.fail.notServer');
  } catch (err) { srvStatus = err.message; }
  srvBusy = false; restoreAsk = false;
  if (document.getElementById('srv-card')) redrawCoachCard(); else toast(srvStatus);
}
function wireCoachCard() {
  const card = document.getElementById('srv-card'); if (!card) return;
  wirePasteLink(main, () => settings());
  const on = (k, fn) => card.querySelector(`[data-srv="${k}"]`)?.addEventListener('click', fn);
  on('save', async () => {
    const url = card.querySelector('#srv-url').value; const token = card.querySelector('#srv-token').value;
    if (!server.checkUrl(url)) { setStatus(t('srv.badUrl')); return; }
    if (!server.checkToken(token)) { setStatus(t('srv.badToken')); return; }
    if (!server.connect(url, token)) { setStatus(t('err.storage')); return; }
    const ok = await runTest();
    if (ok) { toast(t('srv.linked')); server.backup().then(redrawCoachCard); }
    else { const why = srvStatus; server.disconnect(); srvStatus = why; redrawCoachCard(); }   // keep only a connection that works
  });
  on('test', runTest);
  on('backup', async () => {
    srvBusy = true; setStatus(t('srv.backingUp'));
    server.markDirty();                     // "Back up now" always sends (and so also finds a newer copy on the server)
    const r = await server.backup();
    srvBusy = false;
    srvStatus = r.ok ? t('srv.backedUp') : r.conflict ? t('srv.conflict') : r.offline ? t('srv.fail.unreachable') : r.status === 401 ? t('srv.fail.token') : t('srv.fail.notServer');
    redrawCoachCard();
  });
  on('restore', () => { if (!state.sessions.length) restoreFromServer(); else { restoreAsk = true; redrawCoachCard(); } });
  on('restore-yes', restoreFromServer);
  on('restore-no', () => { restoreAsk = false; redrawCoachCard(); });
  on('keep-mine', async () => {
    srvBusy = true; setStatus(t('srv.backingUp'));
    const r = await server.keepMine();
    srvBusy = false; srvStatus = r.ok ? t('srv.backedUp') : r.conflict ? t('srv.conflict') : t('srv.fail.unreachable');
    redrawCoachCard();
  });
  on('disconnect', () => { server.disconnect(); srvStatus = ''; restoreAsk = false; toast(t('srv.disconnected')); redrawCoachCard(); });
}

// Preview-only: three weeks of believable history so the Progress screen has something to show.
function fillSample() {
  const plans = ['lower', 'upper', 'full'];
  const now = new Date();
  let n = 0;
  for (let back = 20; back >= 1; back--) {
    const d = new Date(now); d.setDate(now.getDate() - back);
    if (![1, 3, 5].includes(d.getDay())) continue;
    const plan = data.cards.plans[plans[n % 3]]; n++;
    const items = plan.exercises.map((id) => {
      const card = data.cards.exercises[id];
      const rec = state.ex[id] || (state.ex[id] = { working: card.start, hard: 0, log: [] });
      const used = rec.working;
      const prevUsed = rec.log.length ? rec.log[rec.log.length - 1].used : null;
      const rating = rec.log.length % 2 === 1 ? 'easy' : 'right';
      const step = { dumbbell: 1, machine: 5, cable: 2.5, barbell: 2.5, bodyweight: 2, time: 5 }[card.step];
      const next = rating === 'easy' ? used + step : used;
      rec.log.push({ date: today(d), used, rating });
      rec.working = next;
      const w = card.kind === 'weight' ? used : null;
      const r = card.kind === 'weight' ? 10 : used;
      return { id, sets: [{ w, r }, { w, r }, { w, r }], used, rating, next, prevUsed };
    });
    const start = new Date(d); start.setHours(18, 30);
    const end = new Date(start); end.setMinutes(start.getMinutes() + 52);
    state.sessions.push({ id: `sample${back}`, date: today(d), startedAt: start.toISOString(), endedAt: end.toISOString(), label: plan.label, plan: plans[(n - 1) % 3], goal: 3,
      regions: [...new Set(items.map((it) => regionOf(it.id).id))], items, refuel: 0 });
  }
  state.sessions.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  save();
}

// ---------- start ----------
async function boot() {
  try {
    const [ex, cards, zh] = await Promise.all([
      fetch('data/exercises.json').then((r) => r.json()),
      fetch('data/cards.json').then((r) => r.json()),
      fetch('data/cards.zh.json').then((r) => r.json()),
    ]);
    // 公主 mode lines (edited by hand). A missing or broken file just means the plain messages.
    try { data.cheers = await fetch('data/cheers.json').then((r) => (r.ok ? r.json() : null)); } catch (_) { data.cheers = null; }
    // Optional: Ariel's demo links. A missing or broken file just means no buttons.
    try { data.videos = await fetch('data/videos.json').then((r) => (r.ok ? r.json() : null)); } catch (_) { data.videos = null; }
    // Optional: wger.de extras (descriptions, another view). Loaded after the first screen, never holding it up; an
    // open exercise page redraws once they arrive. Missing = none.
    data.wger = null;
    fetch('data/wger.json').then((r) => (r.ok ? r.json() : null)).then((w) => {
      data.wger = w;
      if (w && (current || routeFromHash()).startsWith('exercise/')) render();
    }).catch(() => {});
    data.db = new Map(ex.map((e) => [e.id, e]));
    data.base = cards; data.zh = zh;
    setLang(state.profile.lang);
    applyLang(state.profile.lang);
  } catch (err) {
    main.innerHTML = `<section class="card"><h1>${t('err.load')}</h1><p>${t('err.loadSub')} (${esc(err.message)})</p></section>`;
    return;
  }
  const setup = window.PEACH_PREVIEW ? null : await server.takeSetupLink();
  current = window.PEACH_PREVIEW ? 'home' : routeFromHash();
  render();
  refreshNotes();
  server.refreshSettings();
  if (setup === true) { toast(server.isHomeScreenApp() ? t('srv.linked') : t('srv.linkedSafari'), 8000); server.backup(); }   // her workouts so far go up right away (a 409 asks first)
  else if (setup === false) toast(t('srv.badLink'));
}

// Offline status follows the newest service worker: ready only when it is active and nothing newer is installing.
let swState = 'serviceWorker' in navigator ? 'installing' : 'unsupported';
function setSw(s) { swState = s; showOfflineStatus(); }
function watchWorker(w, reg) {
  if (!w) return;
  const check = () => {
    if (w.state === 'activated') setSw('ready');
    else if (w.state === 'redundant') setSw(reg?.active && reg.active !== w ? 'ready' : 'failed');   // a failed update leaves the older offline copy working
    else if (w.state === 'installing' || w.state === 'installed' || w.state === 'activating') setSw('installing');
  };
  w.addEventListener('statechange', check);
  check();
}
// Photo progress, as reported by the service worker ({ have, total, filling }).
let photos = null;

function tellWorker(type) {
  if (!('serviceWorker' in navigator) || window.PEACH_PREVIEW) return;
  navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type })).catch(() => {});
}
if ('serviceWorker' in navigator && !window.PEACH_PREVIEW) {
  try { navigator.serviceWorker.startMessages(); } catch (_) {}
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type !== 'photos') return;
    photos = { have: e.data.have, total: e.data.total, filling: e.data.filling && !e.data.done };
    showOfflineStatus();
  });
  // Every time the app opens (or comes back online), fill in any photos that are still missing.
  window.addEventListener('online', () => tellWorker('fill'));
  // Updates: a new version's worker takes over the open page (skipWaiting + clients.claim), but the page keeps running
  // the old code until it reloads. Without this, an update only showed after she fully closed the app and opened it
  // again. The very first worker taking control (first install) is only remembered, never a reload; any later
  // replacement, even in the same open page, is an update.
  let lastController = navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (navigator.onLine) tellWorker('fill');
    const prev = lastController; lastController = navigator.serviceWorker.controller;
    if (!prev) return;
    updateReady = true;
    reloadForUpdate(routeName());   // right away if she's on a calm screen; otherwise at the next one, or below
  });
  // Going to the background (or coming back) is also a safe moment, on the same screens.
  document.addEventListener('visibilitychange', () => { reloadForUpdate(routeName()); });
  // Checking for a new version: an iPhone Home Screen app can go a day without checking on its own (Eason,
  // 2026-12-01: Ruby's icon stayed on an old version while Safari had the new one). So the app asks when it opens,
  // when it comes back to the front and when it comes back online, at most once a minute. A failed check (offline,
  // bad signal) doesn't count, so the next trigger (coming back online, back to the front) tries again at once. A
  // trigger inside the minute isn't dropped: one more check runs when the minute is up, if the app is still in front.
  // ✍️ Claude · 2026-12-01
  let swReg = null; let lastCheck = 0; let retry = null;
  const checkForUpdate = () => {
    if (!swReg || navigator.onLine === false) return;
    const wait = 60000 - (Date.now() - lastCheck);
    if (wait > 0) {
      if (!retry) retry = setTimeout(() => { retry = null; if (document.visibilityState === 'visible') checkForUpdate(); }, wait);
      return;
    }
    lastCheck = Date.now();
    try { swReg.update().catch(() => { lastCheck = 0; }); } catch (_) { /* not supported */ }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate(); });
  window.addEventListener('online', checkForUpdate);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && navigator.onLine) tellWorker('fill'); });
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      if (navigator.onLine) tellWorker('fill'); else tellWorker('status');
      const newest = reg.installing || reg.waiting;
      if (newest) watchWorker(newest, reg); else if (reg.active) setSw('ready');
      reg.addEventListener('updatefound', () => watchWorker(reg.installing, reg));
      swReg = reg;
      if (reg.active) checkForUpdate();   // on open (not during the very first install)
    } catch (err) { console.warn('Offline setup failed', err); setSw('failed'); }
  });
}
// No pinch zoom (Eason, 2026-12-01): iPhone Safari ignores user-scalable=no in a browser tab, so its gesture events
// and two-finger moves are stopped here. Double-tap zoom is off through touch-action in the CSS.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
boot();
