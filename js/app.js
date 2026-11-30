// Peach Ass · router and screens.  ✍️ Claude · 2026-12-01
import { state, save, backupText, parseBackup, replaceAll, resetAll, today } from './store.js';
import { data, esc, demoHTML, startDemos, stepsHTML, moreDetailHTML, exName, regionOf, toast } from './ui.js';
import { renderBodyMap, togglePick } from './bodymap.js';
import { renderSession, planForToday, buildFromRegions, startSession, coachLine, stopTimers } from './session.js';
import { renderProgress, thisWeek, weeklyStreak } from './progress.js';

const main = document.getElementById('main');
const tabs = document.getElementById('tabs');

// ---------- router (hash: #/home, #/map, #/muscle/glutes, #/exercise/<id>, #/session, #/progress, #/settings) ----------
let current = '';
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
  let path = current || routeFromHash();
  if (!state.onboarded) path = 'welcome';
  else if (state.active && !path.startsWith('session') && path !== 'settings' && sessionLock) path = 'session';
  sessionLock = false;
  const [name, arg] = path.split('/');
  const screen = SCREENS[name] || SCREENS.home;
  tabs.hidden = name === 'welcome' || name === 'session';
  tabs.querySelectorAll('a').forEach((a) => a.setAttribute('aria-current', a.dataset.tab === tabFor(name) ? 'page' : 'false'));
  main.scrollTop = 0;
  screen(arg ? decodeURIComponent(arg) : undefined);
  main.focus({ preventScroll: true });
}
let sessionLock = true;   // on app open, jump straight back into an unfinished workout
const tabFor = (n) => ({ map: 'map', muscle: 'map', exercise: 'map', progress: 'progress', settings: 'settings' }[n] || 'home');

// ---------- screens ----------
const SCREENS = {
  welcome: () => onboarding(),
  home: () => home(),
  map: () => renderBodyMap(main, go),
  muscle: (id) => muscle(id),
  exercise: (id) => exercise(id),
  session: () => renderSession(main, go),
  start: () => { if (!state.active) { startSession(planForToday()); } go('session'); },
  build: () => {
    if (!state.active && state.selected.length) startSession(buildFromRegions(state.selected));
    go(state.active ? 'session' : 'map');
  },
  progress: () => renderProgress(main),
  settings: () => settings(),
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Hi' : 'Good evening';
}

function home() {
  const wk = thisWeek();
  const streak = weeklyStreak();
  const last = state.sessions[state.sessions.length - 1];
  const plan = planForToday();
  const favs = state.favourites.filter((id) => data.cards.exercises[id]);
  const lastTxt = last
    ? `${esc(last.label)} · ${new Date(last.startedAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}`
    : 'Nothing yet. Today could be day one!';
  const pips = Array.from({ length: wk.goal }, (_, i) => `<span class="pip ${i < wk.done ? 'pip--on' : ''}"></span>`).join('');
  const cheer = wk.done >= wk.goal ? 'Goal hit this week! 🎉' : wk.done === 0 ? 'A fresh week. You can do this.' : 'Keep going, you\'re on your way.';
  main.innerHTML = `
    <header class="hello">
      <p class="eyebrow">${greeting()}</p>
      <h1>${esc(state.profile.name || 'there')} 🍑</h1>
      <div class="week"><div class="pips" aria-hidden="true">${pips}</div>
        <p><b>${Math.min(wk.done, 99)} of ${wk.goal}</b> workouts this week. ${cheer}</p></div>
    </header>
    ${state.active ? `<a class="btn btn--primary btn--big" href="#/session">Continue my workout ›</a>` : `
    <a class="bigbtn bigbtn--main" href="#/start">
      <span class="bigbtn__icon" aria-hidden="true">▶</span>
      <span><b>Start a workout</b><small>Today: ${esc(plan.label)} · ${plan.ids.length} exercises</small></span>
    </a>`}
    <a class="bigbtn" href="#/map">
      <span class="bigbtn__icon" aria-hidden="true">✋</span>
      <span><b>Choose a muscle</b><small>Tap the body map</small></span>
    </a>
    <section class="mini">
      <div class="card mini__card"><p class="eyebrow">Last workout</p><p>${lastTxt}</p></div>
      <div class="card mini__card"><p class="eyebrow">Streak</p><p><b class="big">${streak}</b> week${streak === 1 ? '' : 's'} 🔥</p></div>
    </section>
    ${favs.length ? `<section class="card"><h3>Favourites ♥</h3><ul class="plain-list links">${favs.map((id) => `<li><a href="#/exercise/${esc(id)}">${esc(exName(id))}</a></li>`).join('')}</ul></section>` : ''}`;
}

function exCard(id) {
  const card = data.cards.exercises[id];
  const db = data.db.get(id);
  const fav = state.favourites.includes(id);
  return `
    <li class="excard">
      <a href="#/exercise/${esc(id)}" class="excard__link">
        <img src="${esc(db?.images?.[0] || '')}" alt="" loading="lazy" decoding="async">
        <span class="excard__body"><b>${esc(card.name)}</b><span class="chip chip--small">${esc(card.chip)}</span></span>
      </a>
      <button class="heart ${fav ? 'heart--on' : ''}" data-fav="${esc(id)}" aria-pressed="${fav}" aria-label="${fav ? 'Remove from' : 'Save to'} favourites">${fav ? '♥' : '♡'}</button>
    </li>`;
}

function wireFavs(root, rerender) {
  root.querySelectorAll('[data-fav]').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault();
    const id = b.dataset.fav; const i = state.favourites.indexOf(id);
    if (i >= 0) state.favourites.splice(i, 1); else { state.favourites.push(id); toast('Saved to favourites ♥'); }
    save(); rerender();
  }));
}

function muscle(id) {
  const r = data.cards.regions.find((x) => x.id === id);
  if (!r) return go('map');
  const picked = state.selected.includes(id);
  main.innerHTML = `
    <header class="topbar"><a class="back" href="#/map" aria-label="Back to body map">‹</a>
      <div><p class="eyebrow">${r.side === 'front' ? 'Front' : 'Back'} of body</p><h1>${esc(r.label)}</h1>
      <p class="muted">${r.exercises.length} beginner exercise${r.exercises.length === 1 ? '' : 's'}. Tap one to learn it.</p></div></header>
    <ul class="exlist">${r.exercises.map(exCard).join('')}</ul>
    <button class="btn ${picked ? '' : 'btn--soft'} btn--big" data-act="pick">${picked ? '✓ Added to my workout' : '＋ Add to my workout'}</button>
    ${state.selected.length ? `<button class="btn btn--primary btn--big" data-act="build">Build my workout (${state.selected.length} picked)</button>` : ''}`;
  wireFavs(main, () => muscle(id));
  main.querySelector('[data-act="pick"]').addEventListener('click', () => { togglePick(id); save(); muscle(id); });
  main.querySelector('[data-act="build"]')?.addEventListener('click', () => go('build'));
}

function exercise(id) {
  const card = data.cards.exercises[id];
  if (!card) return go('map');
  const db = data.db.get(id);
  const r = regionOf(id);
  const fav = state.favourites.includes(id);
  main.innerHTML = `
    <header class="topbar"><a class="back" href="#/muscle/${r.id}" aria-label="Back to ${esc(r.label)}">‹</a>
      <div><p class="eyebrow">${esc(r.label)} · ${esc(card.chip)}</p><h1>${esc(card.name)}</h1></div>
      <button class="heart ${fav ? 'heart--on' : ''}" data-fav="${esc(id)}" aria-pressed="${fav}" aria-label="${fav ? 'Remove from' : 'Save to'} favourites">${fav ? '♥' : '♡'}</button></header>
    ${demoHTML(db?.images, card.name)}
    <p class="coach"><span aria-hidden="true">🍑</span> ${esc(coachLine(id))}</p>
    ${stepsHTML(card, card.name)}
    <section class="card cues"><h3>Remember</h3><ul class="chips">${card.cues.map((c) => `<li class="chip">“${esc(c)}”</li>`).join('')}</ul></section>
    <p class="hint">${esc(card.startHint)}</p>
    ${state.active ? '' : `<button class="btn btn--primary btn--big" data-act="now">Do this now</button>
    <p class="muted small center">Starts a short guided workout with this exercise first.</p>`}
    ${moreDetailHTML(db)}`;
  startDemos(main);
  wireFavs(main, () => exercise(id));
  main.querySelector('[data-act="now"]')?.addEventListener('click', () => { startSession(buildFromRegions([r.id], id)); go('session'); });
}

// ---------- onboarding ----------
let ob = { step: 0, name: '', goal: '', days: 3 };
function onboarding() {
  const steps = [
    () => `
      <div class="ob__art" aria-hidden="true">🍑</div>
      <h1>Hi! I'm your pocket coach 🍑</h1>
      <p class="lead">I'll show you what to do at the gym, step by step. First, what should I call you?</p>
      <label class="field"><span>Your name</span><input id="ob-name" type="text" autocomplete="given-name" value="${esc(ob.name)}" placeholder="Your name"></label>`,
    () => `
      <h1>What's your goal?</h1>
      <p class="lead">No pressure. You can change this later in Settings.</p>
      <div class="choices">${[['Tone up', 'Look and feel firmer'], ['Get stronger', 'Lift a bit more each week'], ['General fitness', 'Feel good and move well']].map(([g, s]) =>
        `<button class="choice ${ob.goal === g ? 'is-on' : ''}" aria-pressed="${ob.goal === g}" data-goal="${g}"><b>${g}</b><small>${s}</small></button>`).join('')}</div>`,
    () => `
      <h1>How many days a week?</h1>
      <p class="lead">Start small. Three is a great place to begin.</p>
      <div class="choices choices--row">${[2, 3, 4].map((d) => `<button class="choice ${ob.days === d ? 'is-on' : ''}" aria-pressed="${ob.days === d}" data-days="${d}"><b class="big">${d}</b><small>days</small></button>`).join('')}</div>`,
    () => `
      <div class="ob__art" aria-hidden="true">💛</div>
      <h1>One quick note</h1>
      <p class="lead safety">This app is not medical advice. If something hurts (sharp pain, not muscle burn), stop.</p>
      <p class="muted">Muscle burn and feeling tired are normal. Sharp, stabbing or joint pain is not.</p>`,
  ];
  const last = ob.step === steps.length - 1;
  main.innerHTML = `
    <section class="ob">
      <div class="ob__dots" aria-label="Step ${ob.step + 1} of ${steps.length}">${steps.map((_, i) => `<span class="${i <= ob.step ? 'on' : ''}"></span>`).join('')}</div>
      ${steps[ob.step]()}
      <div class="ob__nav">
        ${ob.step > 0 ? '<button class="btn" data-ob="back">Back</button>' : ''}
        <button class="btn btn--primary btn--big" data-ob="next">${last ? "Got it. Let's go!" : 'Next'}</button>
      </div>
      ${window.PEACH_PREVIEW && last ? '<button class="btn-text" data-ob="sample">Preview only: fill with sample workouts</button>' : ''}
    </section>`;
  const nameIn = main.querySelector('#ob-name');
  nameIn?.addEventListener('input', () => { ob.name = nameIn.value; });
  main.querySelectorAll('[data-goal]').forEach((b) => b.addEventListener('click', () => { ob.goal = b.dataset.goal; onboarding(); }));
  main.querySelectorAll('[data-days]').forEach((b) => b.addEventListener('click', () => { ob.days = Number(b.dataset.days); onboarding(); }));
  main.querySelector('[data-ob="back"]')?.addEventListener('click', () => { ob.step--; onboarding(); });
  const finishOb = () => {
    Object.assign(state.profile, { name: ob.name.trim(), goal: ob.goal || 'General fitness', days: ob.days });
    state.onboarded = true; save(); go('home');
  };
  main.querySelector('[data-ob="next"]').addEventListener('click', () => {
    if (ob.step === 0 && !ob.name.trim()) { nameIn.focus(); toast('Type your name first 😊'); return; }
    if (ob.step === 1 && !ob.goal) { toast('Pick one. You can change it later.'); return; }
    if (last) finishOb(); else { ob.step++; onboarding(); }
  });
  main.querySelector('[data-ob="sample"]')?.addEventListener('click', () => { fillSample(); finishOb(); });
}

function offlineStatus() {
  if (window.PEACH_PREVIEW) return 'Offline mode is off in this preview.';
  return {
    unsupported: "This browser can't save the app for offline use.",
    failed: "Couldn't get ready for offline use. Open the app again with internet.",
    installing: 'Getting ready for offline use… keep the app open with internet for a moment.',
    ready: 'Ready to use offline ✓',
  }[swState];
}
function showOfflineStatus() { const el = document.getElementById('offline-status'); if (el) el.textContent = offlineStatus(); }

// ---------- settings ----------
let resetStep = 0;
function settings() {
  const p = state.profile;
  const opt = (v, cur, label = v) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${label}</option>`;
  main.innerHTML = `
    <header class="topbar"><div><h1>Settings</h1></div></header>
    <section class="card form">
      <label class="field"><span>Name</span><input id="s-name" type="text" value="${esc(p.name)}" autocomplete="given-name"></label>
      <label class="field"><span>Goal</span><select id="s-goal">${['Tone up', 'Get stronger', 'General fitness'].map((g) => opt(g, p.goal)).join('')}</select></label>
      <label class="field"><span>Days per week</span><select id="s-days">${[2, 3, 4].map((d) => opt(d, p.days)).join('')}</select></label>
      <label class="field"><span>Rest timer</span><select id="s-rest">${[45, 60, 75, 90, 120].map((s) => opt(s, p.rest, `${s} seconds`)).join('')}</select></label>
      <label class="field"><span>Units</span><select id="s-units">${opt('kg', p.units, 'Kilograms (kg)')}${opt('lb', p.units, 'Pounds (lb)')}</select></label>
    </section>
    <section class="card">
      <h3>Backup</h3>
      <p class="muted small">Your workouts live only on this phone. Save a backup now and then.</p>
      <div class="stack">
        <button class="btn" data-act="export">Export backup</button>
        <button class="btn btn--soft" data-act="copy">Copy backup text</button>
        <label class="btn btn--soft file-btn" for="s-file">Import backup file<input id="s-file" type="file" accept="application/json,.json"></label>
        <details class="more"><summary>Paste a backup instead</summary>
          <textarea id="s-paste" rows="4" placeholder="Paste backup text here"></textarea>
          <button class="btn" data-act="paste">Import pasted backup</button></details>
      </div>
    </section>
    <section class="card">
      <h3>Start over</h3>
      ${resetStep === 0 ? '<button class="btn btn--danger" data-act="reset">Reset app</button>' : ''}
      ${resetStep === 1 ? '<p><b>Delete all your workouts and settings?</b></p><div class="row"><button class="btn btn--danger" data-act="reset">Yes, reset</button><button class="btn" data-act="reset-cancel">Cancel</button></div>' : ''}
      ${resetStep === 2 ? '<p><b>Last check: this cannot be undone.</b> Export a backup first if you want to keep anything.</p><div class="row"><button class="btn btn--danger" data-act="reset">Delete everything</button><button class="btn" data-act="reset-cancel">Keep my data</button></div>' : ''}
    </section>
    ${window.PEACH_PREVIEW ? '<section class="card"><h3>Preview tools</h3><p class="muted small">Only in the preview, not in the real app.</p><button class="btn btn--soft" data-act="sample">Add sample workouts</button></section>' : ''}
    <section class="card about">
      <h3>About</h3>
      <p>Peach Ass 🍑 is a pocket coach made with love for one person.</p>
      <p class="small">Exercise photos and the "More detail" text come from free-exercise-db by yuhonas (github.com/yuhonas/free-exercise-db), released into the public domain (Unlicense). Thank you!</p>
      <p class="small" id="offline-status">${offlineStatus()}</p>
      <p class="small muted">Not medical advice. If something hurts (sharp pain, not muscle burn), stop. Everything stays on this phone: no accounts, no tracking.</p>
    </section>`;

  const bind = (id, key, fn = (v) => v) => main.querySelector(id).addEventListener('change', (e) => { p[key] = fn(e.target.value); save(); toast('Saved'); });
  main.querySelector('#s-name').addEventListener('change', (e) => { p.name = e.target.value.trim(); save(); toast('Saved'); });
  bind('#s-goal', 'goal'); bind('#s-days', 'days', Number); bind('#s-rest', 'rest', Number); bind('#s-units', 'units');

  const act = (a, fn) => main.querySelector(`[data-act="${a}"]`)?.addEventListener('click', fn);
  act('export', () => {
    try {
      const blob = new Blob([backupText()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement('a'), { href: url, download: `peach-ass-backup-${today()}.json` });
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('Backup saved. Check your Files app.');
    } catch (_) { toast("Couldn't save the file. Try Copy backup text."); }
  });
  act('copy', async () => {
    try { await navigator.clipboard.writeText(backupText()); toast('Backup copied. Paste it into Notes to keep it.'); }
    catch (_) { const t = main.querySelector('#s-paste'); t.closest('details').open = true; t.value = backupText(); t.select(); toast('Select all and copy the text below.'); }
  });
  const doImport = (text) => {
    try { replaceAll(parseBackup(text)); toast('Backup imported 🎉'); go('home'); }
    catch (err) { toast(err.message); }
  };
  main.querySelector('#s-file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) doImport(await f.text()); });
  act('paste', () => doImport(main.querySelector('#s-paste').value));
  act('reset', () => {
    resetStep++;
    if (resetStep >= 3) { resetStep = 0; try { resetAll(); } catch (err) { toast(err.message); settings(); return; } ob = { step: 0, name: '', goal: '', days: 3 }; toast('App reset.'); go('welcome'); return; }
    settings();
  });
  act('reset-cancel', () => { resetStep = 0; settings(); });
  act('sample', () => { fillSample(); toast('Sample workouts added'); go('progress'); });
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
    state.sessions.push({ id: `sample${back}`, date: today(d), startedAt: start.toISOString(), endedAt: end.toISOString(), label: plan.label, goal: 3,
      regions: [...new Set(items.map((it) => regionOf(it.id).id))], items, refuel: 'Greek yogurt + fruit' });
  }
  state.sessions.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  save();
}

// ---------- start ----------
async function boot() {
  try {
    const [ex, cards] = await Promise.all([
      fetch('data/exercises.json').then((r) => r.json()),
      fetch('data/cards.json').then((r) => r.json()),
    ]);
    data.db = new Map(ex.map((e) => [e.id, e]));
    data.cards = cards;
  } catch (err) {
    main.innerHTML = `<section class="card"><h1>Couldn't load the coach</h1><p>Open the app once with internet, then it works offline. (${esc(err.message)})</p></section>`;
    return;
  }
  current = window.PEACH_PREVIEW ? 'home' : routeFromHash();
  render();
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
if ('serviceWorker' in navigator && !window.PEACH_PREVIEW) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      const newest = reg.installing || reg.waiting;
      if (newest) watchWorker(newest, reg); else if (reg.active) setSw('ready');
      reg.addEventListener('updatefound', () => watchWorker(reg.installing, reg));
    } catch (err) { console.warn('Offline setup failed', err); setSw('failed'); }
  });
}
boot();
