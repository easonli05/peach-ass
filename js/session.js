// Peach Ass · workout session, rest timer, progression.  ✍️ Claude · 2026-12-01
import { state, save, today, fmtWeight, toDisplay, fromDisplay, fmtDelta } from './store.js';
import { data, esc, demoHTML, startDemos, stepsHTML, moreDetailHTML, exName, regionOf, unlockAudio, chime, keepAwake, toast, exerciseVideos, warmupVideos, videoButtonsHTML } from './ui.js';
import { computeBadges, regionRecovery, recoveryText, thisWeek, weeklyStreak, legacyRegion } from './progress.js';
import { cheer, cheekyOn, pickCheer, cheerText } from './cheers.js';
import { t, quote } from './i18n.js';
import { askAbout } from './coach.js';
import { backup, markDirty } from './server.js';

const SETS = 3;
const REPS = 10;

// ---------- progression (section 8) ----------
const DUMBBELLS = [1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22.5, 25, 27.5, 30, 32.5, 35];
const STEP = { barbell: 2.5, cable: 2.5, machine: 5, bodyweight: 2, time: 5 };

// Suggestions stay inside what the set form accepts: never above MAX_KG for weights (reps and seconds have their own caps).
const capFor = (card) => (card.kind === 'weight' ? MAX_KG : card.kind === 'time' ? 1800 : 200);
// Into what the set form accepts, changing nothing that is already acceptable: a value the form would take stays exactly
// as it is (a logged 0.5 kg stays 0.5), only out-of-range values move (above the cap → the cap; 0, negative or
// missing → the lightest suggestion). The progression floor (minWeight) only applies when stepping down (Codex, #71).
function fitForm(card, v) {
  const cap = capFor(card);
  if (card.kind !== 'weight') return Number.isFinite(v) ? Math.min(cap, Math.max(1, Math.round(v))) : 1;
  if (!Number.isFinite(v)) return minWeight(card);
  if (v > cap) return cap;
  if (v > 0 || (v === 0 && card.start === 0)) return v;
  return minWeight(card);
}
const fitWeight = (card, v) => fitForm(card, v);
export function stepUp(card, v) {
  if (card.step === 'dumbbell') return Math.min(capFor(card), DUMBBELLS.find((d) => d > v + 0.01) ?? v + 2.5);
  return Math.min(capFor(card), v + (STEP[card.step] ?? 2.5));
}
// The lightest a suggestion may go: 0 only for an exercise that starts at 0 (the hack squat's sled alone); otherwise
// one step (or the start, if lighter), so the app never suggests a weight its own set form refuses (Codex, #71).
export function minWeight(card) {
  if (card.kind !== 'weight') return 1;
  if (card.start === 0) return 0;
  return Math.min(card.start, STEP[card.step] ?? 2.5);
}
export function stepDown(card, v) {
  if (card.step === 'dumbbell') return [...DUMBBELLS].reverse().find((d) => d < v - 0.01) ?? v;
  return Math.max(minWeight(card), v - (STEP[card.step] ?? 2.5));
}
export const stepWord = (card) => t(`step.${card.step}`);

export function fmtValue(card, v) {
  if (card.kind === 'weight') return fmtWeight(v);
  if (card.kind === 'time') return t('val.time', { v });
  return t('val.reps', { v });
}

export function suggestion(id) {
  const card = data.cards.exercises[id];
  const rec = state.ex[id];
  if (!rec) return { value: card.start, first: true };
  // Older or restored records outside what the form accepts are brought inside it, on every path; a lighter
  // suggestion is never heavier than her working weight (Codex, #71).
  const working = fitForm(card, rec.working);
  if (rec.hard >= 2) return { value: Math.min(working, fitForm(card, stepDown(card, working))), lighter: true };
  const log = rec.log || [];
  const prev = log.length ? log[log.length - 1].used : null;
  return { value: working, up: prev != null && working > prev, prev };
}

export function coachLine(id) {
  const card = data.cards.exercises[id];
  const s = suggestion(id);
  const what = card.kind === 'time' ? t('coach.time', { sets: SETS, v: s.value }) :
    card.kind === 'reps' ? t('coach.reps', { sets: SETS, v: s.value }) : t('coach.weight', { sets: SETS, reps: REPS });
  const w = fmtWeight(s.value);
  const weighted = card.kind === 'weight';
  // A start of 0 kg means "the machine alone, no added plates" (the hack squat's sled): said in words, not "0 kg".
  if (s.first && weighted && s.value === 0) return t('coach.firstEmpty', { what });
  if (s.first) return weighted ? t('coach.firstW', { what, w }) : t('coach.first', { what });
  if (s.lighter) return weighted ? t('coach.lighterW', { what, w }) : t('coach.lighter', { what });
  if (weighted) return s.up ? t('coach.upW', { what, w }) : t('coach.sameW', { what, w });
  return s.up ? t('coach.up', { what }) : t('coach.same', { what });
}

// ---------- building a workout ----------
export function planForToday() {
  const days = String(state.profile.days || 3);
  const rot = data.cards.rotation[days] || data.cards.rotation['3'];
  const key = rot[state.sessions.length % rot.length];
  const plan = data.cards.plans[key];
  return { plan: key, label: plan.label, ids: plan.exercises.slice() };
}

export function buildFromRegions(regionIds, first = null, { topUp = true } = {}) {
  const regions = regionIds.map((id) => data.cards.regions.find((r) => r.id === id)).filter(Boolean);
  const ids = first ? [first] : [];
  const lists = regions.map((r) => r.exercises.slice());
  let added = true;
  while (ids.length < 5 && added) {
    added = false;
    for (const l of lists) {
      const next = l.find((x) => !ids.includes(x));
      if (next && ids.length < 5) { ids.push(next); added = true; }
    }
  }
  // Fewer than 4? Top up from the full-body plan so the session is worth the trip.
  // (Not for "Start with these": that one must only train regions that are ready, even if the workout is shorter.)
  if (topUp) for (const x of data.cards.plans.full.exercises) { if (ids.length >= 4) break; if (!ids.includes(x)) ids.push(x); }
  const regionIds2 = regions.map((r) => r.id);
  return { regionIds: regionIds2, label: regionsLabel(regionIds2), ids };
}

function regionsLabel(ids) {
  const rs = ids.map((id) => data.cards.regions.find((r) => r.id === id)).filter(Boolean);
  return rs.length === 1 ? rs[0].label : rs.map((r) => r.label.replace(/ 🍑/, '')).join(' + ');
}

// A workout's name in the current language (stored as a plan key or region ids; old records keep their text).
export function sessionLabel(x) {
  if (x?.plan && data.cards.plans[x.plan]) return data.cards.plans[x.plan].label;
  if (Array.isArray(x?.regionIds) && x.regionIds.length) return regionsLabel(x.regionIds);
  return x?.label || '';
}

export function refuelText(v) {
  return typeof v === 'number' ? (data.cards.refuel.options[v] ?? '') : (v || '');
}

// ---------- today's workout: one open workout she can keep adding to ----------
export function startSession({ label, ids, plan = null, regionIds = null }) {
  state.active = {
    id: `s${Date.now()}`,
    startedAt: new Date().toISOString(),
    label, plan, regionIds,
    stage: 'warmup',
    warm: {},
    idx: 0,
    items: ids.filter((id) => data.cards.exercises[id]).map((id) => ({ id, sets: [], rating: null })),
    rest: null,
    stretchDone: {},
    refuel: null,
    view: null,          // null | 'picker'
    pickRegion: null,
    askRate: null,       // the move she asked for, held until she rates the exercise she's leaving
    confirmFinish: false,
  };
  save();
}

// Regions of the exercises that have at least one set (what the session counts as trained).
// Region of an exercise: from the current list, or for a retired exercise from its old muscles.
const regionFor = (id) => regionOf(id)?.id || legacyRegion(id);
const isKnown = (it) => !!data.cards.exercises[it.id];
// The next exercise after the current one that is still in the app (-1 if none).
const nextKnownIndex = (a) => a.items.findIndex((it, i) => i > a.idx && isKnown(it));
function lastSetValue(it) {
  const last = it.sets[it.sets.length - 1];
  const kind = data.cards.exercises[it.id]?.kind;
  return kind === 'weight' ? last.w : kind ? last.r : (last.w ?? last.r);
}

export function trainedRegions(a) {
  return [...new Set(a.items.filter((it) => it.sets.length).map((it) => regionFor(it.id)).filter(Boolean))];
}
const anySets = (a) => a.items.some((it) => it.sets.length);
export const hasOpenWorkout = () => !!state.active && state.active.stage !== 'summary';

// Open today's workout, or add to it if one is open. `jump` = exercise to show next.
export function openToday(spec, { jump = null } = {}) {
  if (state.active && state.active.stage === 'summary') state.active = null;
  if (!state.active) { startSession(spec); if (jump) jumpTo(state.active, jump); save(); return 'opened'; }
  addToToday(spec.ids, { jump: jump || spec.ids[0] });
  return 'added';
}

export function addToToday(ids, { jump = null } = {}) {
  const a = state.active;
  if (!a) return;
  for (const id of ids) if (data.cards.exercises[id] && !a.items.some((it) => it.id === id)) a.items.push({ id, sets: [], rating: null });
  // The name now follows what's in the list (a weekly-plan name stops fitting once she mixes in other muscles).
  a.plan = null;
  a.regionIds = [...new Set(a.items.map((it) => regionOf(it.id)?.id).filter(Boolean))];
  if (a.stage === 'stretch' || a.stage === 'refuel') { a.stage = 'exercise'; a.rest = null; }
  a.view = null;
  if (jump && a.stage === 'exercise') leave(a, { type: 'jump', to: a.items.findIndex((it) => it.id === jump) });
  else if (jump) jumpTo(a, jump);
  save();
}
function jumpTo(a, id) { const i = a.items.findIndex((it) => it.id === id); if (i >= 0) a.idx = i; }

// Leaving the current exercise (jump, add, finish): first ask how it felt if she logged sets and hasn't rated it.
function leave(a, action) {
  const it = a.items[a.idx];
  if (a.stage === 'exercise' && it && it.sets.length && !it.rating) { a.askRate = action; return; }
  doLeave(a, action);
}
function doLeave(a, action) {
  a.askRate = null;
  if (!action) return;
  if (action.type === 'jump' && action.to >= 0) { a.idx = action.to; a.view = null; }
  if (action.type === 'add') { a.view = 'picker'; a.pickRegion = null; }
  if (action.type === 'finish') { a.view = null; a.confirmFinish = true; }
}

// ---------- rendering ----------
let restTimer = null;
let cueTimer = null;

export function renderSession(root, go) {
  clearInterval(restTimer); clearInterval(cueTimer);
  const a = state.active;
  if (a) {
    // Exercises no longer in the app: drop them unless she logged sets on them (those still count when she finishes).
    const kept = a.items.filter((it) => isKnown(it) || it.sets.length);
    if (kept.length !== a.items.length || (a.items[a.idx] && !isKnown(a.items[a.idx]))) {
      // Keep the cursor on the same exercise, or the next one that is still in the app, or the one before.
      const cur = a.items[a.idx];
      const nextKnown = a.items.slice(a.idx).find(isKnown) || [...a.items.slice(0, a.idx)].reverse().find(isKnown);
      a.items = kept; a.rest = null;
      if (!kept.length && a.stage !== 'exercise') state.active = null;
      else a.idx = nextKnown ? kept.indexOf(nextKnown) : Math.max(0, kept.indexOf(cur));
      save();
    }
  }
  if (!state.active) { go('home'); return; }
  if (a.idx >= a.items.length) a.idx = Math.max(0, a.items.length - 1);
  keepAwake(a.stage !== 'summary');
  let view;
  if (a.stage === 'exercise' && (a.view === 'picker' || !a.items.some(isKnown))) view = pickerView;
  else view = { warmup: warmupView, exercise: exerciseView, stretch: stretchView, refuel: refuelView, summary: summaryView }[a.stage];
  root.innerHTML = view(a);
  startDemos(root);
  wire(root, a, go);
  if ((a.stage === 'exercise' || a.stage === 'stretch') && a.rest && root.querySelector('#rest-time')) runRest(root, a, go);
}

function progressDots(a) {
  const stages = ['warmup', 'exercise', 'stretch', 'refuel', 'summary'];
  const names = ['warmup', 'exercise', 'stretch', 'refuel', 'done'].map((k) => t(`flow.${k}`));
  const cur = stages.indexOf(a.stage);
  return `<ol class="flow" aria-label="${t('flow.label')}">${names.map((n, i) =>
    `<li class="${i < cur ? 'is-done' : ''} ${i === cur ? 'is-now' : ''}" ${i === cur ? 'aria-current="step"' : ''}>${n}</li>`).join('')}</ol>`;
}

function header(a, title, sub = '') {
  return `
    <header class="topbar">
      <div><p class="eyebrow">${esc(sessionLabel(a))}</p><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div>
    </header>
    ${progressDots(a)}
    ${a.confirmFinish ? `
      <section class="card confirm" role="alertdialog" aria-label="${t('today.finishQ')}">
        ${anySets(a) ? `<p><b>${t('today.finishQ')}</b></p><p class="muted">${t('today.finishSub')}</p>
        <div class="row"><button class="btn btn--primary" data-act="finish-yes">${t('today.finishYes')}</button>
        <button class="btn" data-act="finish-no">${t('today.keep')}</button></div>`
        : `<p><b>${t('today.finishNone')}</b></p>
        <div class="row"><button class="btn btn--primary" data-act="close-empty">${t('today.close')}</button>
        <button class="btn" data-act="finish-no">${t('today.keep')}</button></div>`}
      </section>` : ''}`;
}

function warmupView(a) {
  const first = exName(a.items[0]?.id);
  const items = data.cards.warmup.map((w) => {
    const text = w.id === 'practice' ? (a.items.length ? t('warm.practice', { name: first }) : w.text) : w.text;
    return `
      <label class="check" for="w-${w.id}">
        <input type="checkbox" id="w-${w.id}" data-warm="${w.id}" ${a.warm[w.id] ? 'checked' : ''}>
        <span class="check__box" aria-hidden="true"></span>
        <span><b>${esc(text)}</b><br><span class="muted">${esc(w.hint)}</span></span>
      </label>`;
  }).join('');
  const list = a.items.map((it) => `<li>${esc(exName(it.id))}</li>`).join('');
  return `
    ${header(a, t('warm.title'), t('warm.sub'))}
    <section class="stack">${items}</section>
    ${videoButtonsHTML(warmupVideos())}
    ${list ? `<section class="card"><h3>${t('warm.today')}</h3><ol class="plain-list">${list}</ol></section>` : ''}
    <button class="btn btn--primary btn--big" data-act="to-exercise">${t('warm.go')}</button>`;
}

function restHTML(a) {
  if (!a.rest) return '';
  const card = data.cards.exercises[a.items[a.idx].id];
  return `
    <section class="card rest" aria-live="polite">
      <p class="eyebrow">${t('rest.title')}</p>
      <p class="rest__time" id="rest-time">0:00</p>
      <p class="rest__cue" id="rest-cue">${quote(esc(card.cues[0]))}</p>
      ${cheerText(a.rest.cheer) ? `<p class="rest__cheer">${esc(cheerText(a.rest.cheer))}</p>` : ''}
      <div class="row"><button class="btn" data-act="rest-add">${t('rest.add')}</button><button class="btn" data-act="rest-skip">${t('rest.skip')}</button></div>
    </section>`;
}

// Today's list: every exercise, tap to jump, remove ones with no sets; add more; finish.
function todayListHTML(a) {
  const rows = a.items.map((it, i) => {
    const n = it.sets.length;
    const cur = i === a.idx && a.view !== 'picker';
    return `<li class="today__row ${cur ? 'is-now' : ''}">
      <button class="today__go" type="button" ${isKnown(it) ? `data-jump="${i}"` : 'disabled'} ${cur ? 'aria-current="true"' : ''}>
        <span class="today__name">${esc(exName(it.id))}</span>
        <span class="today__meta">${n ? `${'✓'.repeat(Math.min(n, 6))} ${esc(t('today.sets', { n }))}` : esc(t('today.none'))}</span>
      </button>
      ${n ? '' : `<button class="today__x" type="button" data-remove="${i}" aria-label="${esc(t('today.remove', { name: exName(it.id) }))}">×</button>`}
    </li>`;
  }).join('');
  return `
    <section class="card today">
      <h3>${t('today.list')}</h3>
      <ol class="today__list">${rows}</ol>
      <button class="btn btn--soft" data-act="add-ex">${t('today.addEx')}</button>
      <button class="btn-text" data-act="finish">${t('today.finish')}</button>
    </section>`;
}

function exerciseView(a) {
  const it = a.items[a.idx];
  const card = data.cards.exercises[it.id];
  const db = data.db.get(it.id);
  const s = suggestion(it.id);
  const done = it.sets.length;
  const last = it.sets[done - 1];
  // Pre-filled from the last set (or the suggestion), kept inside what the form accepts: a set logged before these
  // limits (e.g. 550 kg) stays in her log, but the next set's pre-fill is brought into range (Codex, #71).
  const wVal = card.kind === 'weight' ? fitWeight(card, last ? last.w : s.value) : null;
  const rVal = Math.min(card.kind === 'time' ? 1800 : 200, Math.max(1, Math.round(last ? last.r : (card.kind === 'weight' ? REPS : s.value)) || 1));
  const marks = Array.from({ length: Math.max(SETS, done) }, (_, i) => `<span class="mark ${i < done ? 'mark--done' : ''}">${i < done ? '✓' : '○'}</span>`).join('');
  const hasNext = nextKnownIndex(a) >= 0;
  const nextBtn = (primary) => (hasNext
    ? `<button class="btn ${primary ? 'btn--primary btn--big' : ''}" data-act="next">${t('today.next')}</button>`
    : `<button class="btn ${primary ? 'btn--primary btn--big' : ''}" data-act="add-ex">${t('today.addEx')}</button>`);

  let tracker;
  if (a.askRate) {
    tracker = `
      <section class="card rate">
        <h3>${esc(t('rate.leave', { name: card.name }))}</h3>
        <div class="rate__row">
          <button class="btn rate__btn" data-rate="easy">😌<br>${t('rate.easy')}</button>
          <button class="btn rate__btn" data-rate="right">🙂<br>${t('rate.right')}</button>
          <button class="btn rate__btn" data-rate="hard">😮‍💨<br>${t('rate.hard')}</button>
        </div>
        <p class="muted small">${t('rate.help')}</p>
      </section>`;
  } else if (done >= SETS && !it.extra) {
    tracker = `
      <section class="card tracker" id="tracker">
        <div class="tracker__head"><h3>${t('today.done3', { n: done })}</h3><div class="marks" aria-label="${t('set.marks', { n: done, of: SETS })}">${marks}</div></div>
        ${nextBtn(true)}
        <button class="btn" data-act="more">${t('today.more')}</button>
      </section>`;
  } else {
    const wField = card.kind === 'weight' ? `
      <label class="field"><span>${t('set.weight', { u: esc(state.profile.units) })}</span>
        <input id="in-w" type="number" inputmode="decimal" step="0.5" min="0" value="${toDisplay(wVal)}" data-kg="${wVal}"></label>` : '';
    const rLabel = card.kind === 'time' ? t('unit.seconds') : t('unit.repsLabel');
    const rField = `<label class="field"><span>${rLabel}</span>
        <input id="in-r" type="number" inputmode="numeric" step="1" min="1" value="${rVal}"></label>`;
    const title = done + 1 <= SETS ? t('set.title', { n: done + 1, of: SETS }) : t('today.bonus', { n: done + 1 });
    tracker = `
      <section class="card tracker" id="tracker">
        <div class="tracker__head"><h3>${title}</h3><div class="marks" aria-label="${t('set.marks', { n: done, of: SETS })}">${marks}</div></div>
        <div class="fields">${wField}${rField}</div>
        <p class="set-err" id="set-err" role="alert" hidden></p>
        ${a.rest ? '' : `<button class="btn btn--primary btn--big" data-act="set-done">${t('set.done')}</button>`}
        ${done ? nextBtn(false) : ''}
      </section>`;
  }

  const flash = cheerText(a.flash); a.flash = null;   // the warm-up banner shows once
  return `
    ${header(a, esc(card.name), t('ses.exOf', { n: a.idx + 1, of: a.items.length }))}
    ${flash ? `<p class="flash" role="status">${esc(flash)}</p>` : ''}
    ${restHTML(a)}
    ${demoHTML(db?.images, card.name)}
    <p class="coach"><span aria-hidden="true">🍑</span> ${esc(coachLine(it.id))}</p>
    ${tracker}
    <button class="btn btn--soft ask-coach" type="button" data-ask-coach="${esc(it.id)}">${t('coach.ask')}</button>
    ${todayListHTML(a)}
    ${stepsHTML(card, card.name)}
    ${videoButtonsHTML(exerciseVideos(it.id))}
    <p class="hint">${esc(card.startHint)}</p>
    ${moreDetailHTML(db, card)}`;
}

// "＋ Add exercise": pick a muscle, then an exercise; it's appended and shown.
function pickerView(a) {
  const rec = regionRecovery();
  const back = a.items.length ? `<button class="btn-text" data-act="pick-cancel">${t('pick.cancel')}</button>` : '';
  if (!a.pickRegion) {
    const rows = data.cards.regions.map((r) => `
      <li><button class="pick__row" type="button" data-pick-region="${r.id}">
        <span><b>${esc(r.label)}</b><span class="bm__status"><i class="bm__dot bm__dot--${rec[r.id].state}" aria-hidden="true"></i>${esc(recoveryText(rec[r.id]))}</span></span>
        <span aria-hidden="true">›</span></button></li>`).join('');
    return `${header(a, t('pick.title'), t('pick.sub'))}<ul class="pick__list">${rows}</ul>${back}`;
  }
  const r = data.cards.regions.find((x) => x.id === a.pickRegion);
  const cards = r.exercises.map((id) => {
    const card = data.cards.exercises[id]; const inList = a.items.some((it) => it.id === id);
    return `<li><button class="pick__ex" type="button" data-pick-ex="${id}">
      <img class="thumb" src="data/thumbs/${esc(id)}.svg" data-fallback="${esc(data.db.get(id)?.images?.[0] || '')}" alt="" width="64" height="64">
      <span><b>${esc(card.name)}</b><span class="muted small">${inList ? t('pick.in') : esc(card.chip)}</span></span>
      <span class="pick__plus" aria-hidden="true">${inList ? '›' : '＋'}</span></button></li>`;
  }).join('');
  return `${header(a, esc(r.label), t('pick.title'))}
    <button class="btn-text" data-act="pick-back">${t('pick.back')}</button>
    <ul class="pick__list">${cards}</ul>${back}`;
}

function stretchList(a) {
  const ids = [];
  for (const it of a.items) {
    if (!it.sets.length) continue;
    const r = data.cards.regions.find((x) => x.id === regionFor(it.id));
    if (r && !ids.includes(r.stretch)) ids.push(r.stretch);
  }
  return ids;
}

function stretchView(a) {
  const ids = stretchList(a);
  const cards = ids.map((id) => {
    const c = data.cards.stretches[id];
    const db = c.dbId ? data.db.get(c.dbId) : null;
    const on = a.stretchDone[id];
    return `
      <article class="stretch ${on ? 'is-done' : ''}">
        ${demoHTML(db?.images, c.name, c.art)}
        <p class="coach"><span aria-hidden="true">⏱</span> ${esc(t('str.hold', { h: c.hold }))}</p>
        ${stepsHTML(c, c.name)}
        <button class="btn ${on ? '' : 'btn--soft'}" data-stretch="${id}">${on ? t('str.done') : t('str.mark')}</button>
      </article>`;
  }).join('') || `<p class="card">${t('str.none')}</p>`;
  return `
    ${header(a, t('str.title'), t('str.sub'))}
    ${restHTML(a)}
    <section class="stack">${cards}</section>
    <button class="btn btn--primary btn--big" data-act="to-refuel">${t('str.next')}</button>`;
}

function refuelView(a) {
  const r = data.cards.refuel;
  return `
    ${header(a, t('ref.title'), esc(r.hint))}
    <section class="card">
      <h3>${esc(r.title)}</h3>
      <div class="chips">${r.options.map((o, i) => `<button class="chip ${a.refuel === i ? 'chip--on' : ''}" aria-pressed="${a.refuel === i}" data-refuel="${i}">${esc(o)}</button>`).join('')}</div>
    </section>
    <button class="btn btn--primary btn--big" data-act="to-summary">${t('ref.summary')}</button>`;
}

function summaryView(a) {
  const rec = state.sessions.find((s) => s.id === a.id);
  if (!rec) return `<p>${t('sum.saved')}</p>`;
  const sets = rec.items.reduce((n, it) => n + it.sets.length, 0);
  const mins = Math.max(1, Math.round((new Date(rec.endedAt) - new Date(rec.startedAt)) / 60000));
  const wins = [];
  for (const it of rec.items) {
    const card = data.cards.exercises[it.id];
    if (!card) continue;   // a retired exercise: still saved and listed, no win line
    if (it.prevUsed != null && it.used > it.prevUsed + 0.01) {
      const d = card.kind === 'weight' ? `+${fmtDelta(it.used - it.prevUsed)}` : `+${it.used - it.prevUsed} ${card.kind === 'time' ? t('unit.s') : t('unit.reps')}`;
      wins.push(t('sum.up', { d, name: card.name.toLowerCase() }));
    }
    if (it.rating === 'easy') wins.push(t('sum.nextTime', { v: fmtValue(card, it.next), name: card.name.toLowerCase(), step: stepWord(card) }));
  }
  const badges = (a.newBadges || []).map((b) => `<li class="badge badge--on"><span>${b.icon}</span>${esc(b.name)}</li>`).join('');
  return `
    ${header(a, esc(cheerText(a.headline) || t('sum.title')), t('sum.sub'))}
    ${cheerText(a.note) ? `<aside class="eason-note"><span class="eason-note__from">💌 ${t('cheer.from')}</span><p>${esc(cheerText(a.note))}</p></aside>` : ''}
    ${cheerText(a.weekly) ? `<p class="flash flash--small">${esc(cheerText(a.weekly))}</p>` : ''}
    <section class="stats">
      <div class="stat"><b>${rec.items.length}</b><span>${t('sum.exercises')}</span></div>
      <div class="stat"><b>${sets}</b><span>${t('sum.sets')}</span></div>
      <div class="stat"><b>${mins}</b><span>${t('sum.minutes', { n: mins })}</span></div>
    </section>
    <section class="card"><h3>${t('sum.list')}</h3><ul class="plain-list">${rec.items.map((it) => `<li>${esc(t('sum.item', { name: exName(it.id), n: it.sets.length }))}</li>`).join('')}</ul></section>
    ${wins.length ? `<section class="card"><h3>${t('sum.wins')}</h3><ul class="plain-list">${wins.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>` : ''}
    ${badges ? `<section class="card"><h3>${t('sum.badge')}</h3><ul class="badges">${badges}</ul></section>` : ''}
    ${refuelText(rec.refuel) ? `<p class="muted">${esc(t('sum.refuel', { v: refuelText(rec.refuel) }))}</p>` : ''}
    <button class="btn btn--primary btn--big" data-act="close">${t('sum.home')}</button>`;
}

// ---------- actions ----------
function wire(root, a, go) {
  const rerender = () => { save(); renderSession(root, go); };
  const top = () => window.scrollTo(0, 0);
  root.querySelectorAll('[data-warm]').forEach((el) => el.addEventListener('change', () => { a.warm[el.dataset.warm] = el.checked; save(); }));
  root.querySelectorAll('[data-stretch]').forEach((el) => el.addEventListener('click', () => { const k = el.dataset.stretch; a.stretchDone[k] = !a.stretchDone[k]; rerender(); }));
  root.querySelectorAll('[data-refuel]').forEach((el) => el.addEventListener('click', () => { const i = Number(el.dataset.refuel); a.refuel = a.refuel === i ? null : i; rerender(); }));
  root.querySelectorAll('[data-rate]').forEach((el) => el.addEventListener('click', () => { const next = a.askRate; rate(a, el.dataset.rate); doLeave(a, next); rerender(); top(); }));
  root.querySelectorAll('[data-jump]').forEach((el) => el.addEventListener('click', () => {
    const to = Number(el.dataset.jump); if (to === a.idx && a.view !== 'picker') return;
    leave(a, { type: 'jump', to }); rerender(); top();
  }));
  root.querySelectorAll('[data-remove]').forEach((el) => el.addEventListener('click', () => {
    const i = Number(el.dataset.remove); if (a.items[i]?.sets.length) return;   // only exercises with no sets
    a.items.splice(i, 1);
    if (a.idx > i || a.idx >= a.items.length) a.idx = Math.max(0, a.idx - 1);
    a.regionIds = [...new Set(a.items.map((it) => regionOf(it.id)?.id).filter(Boolean))];
    rerender();
  }));
  root.querySelectorAll('[data-pick-region]').forEach((el) => el.addEventListener('click', () => { a.pickRegion = el.dataset.pickRegion; rerender(); top(); }));
  root.querySelectorAll('[data-pick-ex]').forEach((el) => el.addEventListener('click', () => {
    const id = el.dataset.pickEx;
    addToToday([id]); jumpTo(a, id); a.view = null; a.pickRegion = null; a.askRate = null; rerender(); top();
  }));

  root.querySelectorAll('[data-ask-coach]').forEach((el) => el.addEventListener('click', () => { save(); askAbout(el.dataset.askCoach, 'workout', go); }));
  root.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('click', () => {
    const act = el.dataset.act;
    unlockAudio();
    if (act === 'to-exercise') { a.stage = 'exercise'; a.idx = 0; a.flash = pickCheer('warmupDone'); rerender(); top(); }
    if (act === 'set-done') { if (setDone(root, a)) rerender(); }
    if (act === 'more') { a.items[a.idx].extra = true; rerender(); }
    if (act === 'next') { const to = nextKnownIndex(a); leave(a, to >= 0 ? { type: 'jump', to } : { type: 'add' }); rerender(); top(); }
    if (act === 'add-ex') { leave(a, { type: 'add' }); rerender(); top(); }
    if (act === 'pick-back') { a.pickRegion = null; rerender(); }
    if (act === 'pick-cancel') { a.view = null; a.pickRegion = null; rerender(); top(); }
    if (act === 'finish') { leave(a, { type: 'finish' }); rerender(); top(); }
    if (act === 'finish-no') { a.confirmFinish = false; rerender(); }
    if (act === 'finish-yes') { finishToStretch(a); rerender(); top(); }
    if (act === 'close-empty') { state.active = null; save(); keepAwake(false); toast(t('today.closed')); go('home'); }
    if (act === 'rest-add') { a.rest.endAt += 15000; save(); }
    if (act === 'rest-skip') { a.rest = null; rerender(); }
    if (act === 'to-refuel') { a.rest = null; a.stage = 'refuel'; rerender(); top(); }
    if (act === 'to-summary') { finish(a); rerender(); top(); }
    if (act === 'close') { state.active = null; save(); keepAwake(false); go('home'); }
  }));
}

// Home's "finish your last workout?": the same path as the Finish button (rating first if needed, then the confirm).
export function requestFinish(a) {
  if (!a) return;
  if (a.stage === 'warmup') a.stage = 'exercise';
  if (!isKnown(a.items[a.idx] || {})) { const k = a.items.findIndex(isKnown); if (k >= 0) a.idx = k; }
  a.view = null; a.pickRegion = null;
  leave(a, { type: 'finish' });
}

// "Finish today's workout": stretches for every region trained today (or close it if nothing was logged).
export function finishToStretch(a) {
  a.confirmFinish = false; a.askRate = null; a.view = null;
  if (!anySets(a)) { state.active = null; save(); return false; }
  a.stage = 'stretch';
  return true;
}

// A set is saved only when its numbers make sense; otherwise a short message under the fields says what to fix, and
// nothing is saved and no rest timer starts (Audrey's review, #71). Weight: a number from 0 (0 only where the exercise
// starts at 0, the hack squat's sled alone) up to 500 kg. Reps 1–200 whole; seconds 1–1800.
const MAX_KG = 500;
function checkSet(card, w, r) {
  if (card.kind === 'weight') {
    if (w == null || !Number.isFinite(w)) return 'set.errWeight';
    if (w < 0 || w > MAX_KG || (w === 0 && card.start !== 0)) return 'set.errWeight';
  }
  const max = card.kind === 'time' ? 1800 : 200;
  if (!Number.isInteger(r) || r < 1 || r > max) return card.kind === 'time' ? 'set.errTime' : 'set.errReps';
  return null;
}
// Returns true when the set was saved.
function setDone(root, a) {
  const it = a.items[a.idx];
  const card = data.cards.exercises[it.id];
  const wIn = root.querySelector('#in-w');
  const rIn = root.querySelector('#in-r');
  let w = null;
  if (card.kind === 'weight') {
    // Keep the exact stored kg when she leaves the pre-filled number alone (lb display rounds).
    const pre = parseFloat(wIn?.dataset.kg);
    const raw = String(wIn?.value ?? '').trim();
    w = (wIn && !isNaN(pre) && raw === String(toDisplay(pre))) ? pre : (/^(\d+([.,]\d*)?|[.,]\d+)$/.test(raw) ? fromDisplay(raw) : null);
  }
  const rawR = String(rIn?.value ?? '').trim();
  const r = /^\d+$/.test(rawR) ? Number(rawR) : NaN;
  const err = checkSet(card, w, r);
  const msg = root.querySelector('#set-err');
  if (err) {
    if (msg) { msg.textContent = t(err, { zero: card.start === 0, max: card.kind === 'weight' ? toDisplay(MAX_KG) : '', u: state.profile.units }); msg.hidden = false; }
    (err === 'set.errWeight' ? wIn : rIn)?.focus();
    return false;
  }
  it.sets.push({ w, r });
  it.extra = false;
  if (it.rating) {   // more sets after rating: ask again when she leaves, and forget what the old rating worked out
    it.rating = null; it.staged = false;
    delete it.used; delete it.next; delete it.prevUsed; delete it.hard;
  }
  startRest(a);
  if (a.rest && Math.random() < 1 / 3) a.rest.cheer = pickCheer('setDone');
  return true;
}

function startRest(a) {
  a.rest = { endAt: Date.now() + (state.profile.rest || 60) * 1000 };
}

function rate(a, rating) {
  const it = a.items[a.idx];
  const card = data.cards.exercises[it.id];
  const last = it.sets[it.sets.length - 1];
  const used = card.kind === 'weight' ? last.w : last.r;
  const rec = state.ex[it.id];
  const prevUsed = rec?.log?.length ? rec.log[rec.log.length - 1].used : null;
  const next = rating === 'easy' ? stepUp(card, used) : used;   // never more than one step
  const prevHard = Number.isInteger(rec?.hard) && rec.hard >= 0 ? rec.hard : 0;
  const hard = rating === 'hard' ? prevHard + 1 : 0;
  // Staged on the workout; saved to her history only when the workout is finished (see finish()).
  Object.assign(it, { rating, used, next, prevUsed, hard, staged: true });
  const heavier = card.kind === 'weight' && prevUsed != null && used > prevUsed + 0.01;
  const princess = heavier ? cheer('heavier', { delta: fmtDelta(used - prevUsed) }) : cheer('exerciseDone');
  if (princess) toast(rating === 'easy' ? `${princess} · ${t('toast.next', { v: fmtValue(card, next) })}` : princess);
  else if (rating === 'easy') toast(t('toast.next', { v: fmtValue(card, next) }));
  else if (hard >= 2) toast(t('toast.twoHard'));
  else toast(rating === 'hard' ? t('toast.hard') : t('toast.nice'));
}

function finish(a) {
  const before = computeBadges().filter((b) => b.earned).map((b) => b.id);
  const weekBefore = thisWeek();
  const items = a.items.filter((it) => it.sets.length).map((it) => ({
    id: it.id, sets: it.sets, used: it.rating && it.used != null ? it.used : lastSetValue(it),
    rating: it.rating, next: it.next, prevUsed: it.prevUsed ?? null,
  }));
  const rec = {
    id: a.id, date: today(new Date(a.startedAt)), startedAt: a.startedAt, endedAt: new Date().toISOString(),
    label: sessionLabel({ ...a, regionIds: trainedRegions(a) }), plan: trainedRegions(a).length && a.plan ? a.plan : null,
    regionIds: trainedRegions(a), goal: state.profile.days || 3, regions: [...new Set(items.map((it) => regionFor(it.id)).filter(Boolean))],
    items, refuel: a.refuel,
  };
  if (items.length && !state.sessions.some((s) => s.id === rec.id)) {
    state.sessions.push(rec);
    markDirty();
    setTimeout(() => { backup(); }, 0);    // after this step is saved; offline or not connected: tried again later
    for (const it of a.items) {                      // commit progression for rated exercises
      // Commit ratings staged by this version, plus pending ones from e23be7e (it saved `hard`
      // but no `staged` flag). Ratings from 2c657b8 have no `hard`: they were committed at rating time.
      const pending = it.staged === true || (it.staged === undefined && 'hard' in it);
      if (!it.rating || !pending) continue;
      it.staged = false;
      const ex = state.ex[it.id] || (state.ex[it.id] = { working: it.used, hard: 0, log: [] });
      ex.log.push({ date: rec.date, used: it.used, rating: it.rating });
      ex.working = it.next;
      ex.hard = Number.isInteger(it.hard) && it.hard >= 0 ? it.hard : (it.rating === 'hard' ? 1 : 0);   // never trust a bad counter
    }
  }
  state.selected = [];
  a.newBadges = computeBadges().filter((b) => b.earned && !before.includes(b.id));
  // 公主 mode: headline, weekly goal, and one note from Eason (the glute tease on glute days, if cheeky mode is on)
  a.headline = pickCheer('workoutDone');
  const weekAfter = thisWeek();
  a.weekly = weekBefore.done < weekAfter.goal && weekAfter.done >= weekAfter.goal ? pickCheer('weeklyGoal', { n: weeklyStreak() }) : null;
  const gluteDay = items.some((it) => regionFor(it.id) === 'glutes');
  const tease = gluteDay && cheekyOn() ? pickCheer('teaseGlutes') : null;
  a.note = tease || (Math.random() < 0.25 ? pickCheer('fromEason') : null);
  a.stage = 'summary';
  keepAwake(false);
}

function runRest(root, a, go) {
  const timeEl = root.querySelector('#rest-time');
  const cueEl = root.querySelector('#rest-cue');
  const card = data.cards.exercises[a.items[a.idx].id];
  let cue = 0;
  const tick = () => {
    if (!state.active || !a.rest) { clearInterval(restTimer); return; }
    const left = Math.max(0, Math.ceil((a.rest.endAt - Date.now()) / 1000));
    if (timeEl) timeEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (left <= 0) {
      clearInterval(restTimer); clearInterval(cueTimer);
      a.rest = null; save(); chime(); toast(a.stage === 'stretch' ? t('rest.overStretch') : t('rest.overSet'));
      renderSession(root, go);
      return true;
    }
    return false;
  };
  if (tick()) return;
  restTimer = setInterval(tick, 250);
  cueTimer = setInterval(() => {
    cue = (cue + 1) % card.cues.length;
    if (cueEl) cueEl.textContent = quote(card.cues[cue]);
  }, 8000);
}

export function stopTimers() { clearInterval(restTimer); clearInterval(cueTimer); }
