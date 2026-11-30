// Peach Ass · workout session, rest timer, progression.  ✍️ Claude · 2026-12-01
import { state, save, today, fmtWeight, toDisplay, fromDisplay, fmtDelta } from './store.js';
import { data, esc, demoHTML, startDemos, stepsHTML, moreDetailHTML, exName, regionOf, unlockAudio, chime, keepAwake, toast } from './ui.js';
import { computeBadges } from './progress.js';

const SETS = 3;
const REPS = 10;

// ---------- progression (section 8) ----------
const DUMBBELLS = [1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22.5, 25, 27.5, 30, 32.5, 35];
const STEP = { barbell: 2.5, cable: 2.5, machine: 5, bodyweight: 2, time: 5 };

export function stepUp(card, v) {
  if (card.step === 'dumbbell') return DUMBBELLS.find((d) => d > v + 0.01) ?? v + 2.5;
  return v + (STEP[card.step] ?? 2.5);
}
export function stepDown(card, v) {
  if (card.step === 'dumbbell') return [...DUMBBELLS].reverse().find((d) => d < v - 0.01) ?? v;
  const min = card.kind === 'weight' ? 0 : 1;
  return Math.max(min, v - (STEP[card.step] ?? 2.5));
}
export const stepWord = (card) => ({ dumbbell: 'next pair up', machine: 'next pin', cable: 'next pin', barbell: '+2.5 kg', bodyweight: '+2 reps', time: '+5 seconds' }[card.step]);

export function fmtValue(card, v) {
  if (card.kind === 'weight') return fmtWeight(v);
  if (card.kind === 'time') return `${v} s`;
  return `${v} reps`;
}

export function suggestion(id) {
  const card = data.cards.exercises[id];
  const rec = state.ex[id];
  if (!rec) return { value: card.start, first: true };
  if (rec.hard >= 2) return { value: stepDown(card, rec.working), lighter: true };
  const log = rec.log || [];
  const prev = log.length ? log[log.length - 1].used : null;
  return { value: rec.working, up: prev != null && rec.working > prev, prev };
}

export function coachLine(id) {
  const card = data.cards.exercises[id];
  const s = suggestion(id);
  const what = card.kind === 'time' ? `${SETS} holds of ${s.value} seconds` :
    card.kind === 'reps' ? `${SETS} sets of ${s.value} reps` : `${SETS} sets of ${REPS}`;
  if (s.first) return card.kind === 'weight' ? `${what}. Start light: ${fmtWeight(s.value)}.` : `${what}. Go slow and steady.`;
  if (s.lighter) return `${what}. The last two felt hard, so go one step lighter today${card.kind === 'weight' ? `: ${fmtWeight(s.value)}` : ''}.`;
  if (card.kind === 'weight') return s.up ? `${what} at ${fmtWeight(s.value)}. That's up from last time. You've got this!` : `${what} at ${fmtWeight(s.value)}, same as last time.`;
  return s.up ? `${what}. That's up from last time!` : `${what}, same as last time.`;
}

// ---------- building a workout ----------
export function planForToday() {
  const days = String(state.profile.days || 3);
  const rot = data.cards.rotation[days] || data.cards.rotation['3'];
  const key = rot[state.sessions.length % rot.length];
  const plan = data.cards.plans[key];
  return { label: plan.label, ids: plan.exercises.slice() };
}

export function buildFromRegions(regionIds, first = null) {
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
  for (const x of data.cards.plans.full.exercises) { if (ids.length >= 4) break; if (!ids.includes(x)) ids.push(x); }
  const label = regions.length === 1 ? regions[0].label : regions.map((r) => r.label.replace(/ 🍑/, '')).join(' + ');
  return { label, ids };
}

export function startSession({ label, ids }) {
  state.active = {
    id: `s${Date.now()}`,
    startedAt: new Date().toISOString(),
    label,
    stage: 'warmup',
    warm: {},
    idx: 0,
    items: ids.map((id) => ({ id, sets: [], rating: null })),
    rest: null,
    stretchDone: {},
    refuel: null,
    confirmEnd: false,
  };
  save();
}

// ---------- rendering ----------
let restTimer = null;
let cueTimer = null;

export function renderSession(root, go) {
  clearInterval(restTimer); clearInterval(cueTimer);
  const a = state.active;
  if (a) {
    // Drop exercises that are no longer in the app (e.g. after the exercise list changed).
    const known = a.items.filter((it) => data.cards.exercises[it.id]);
    if (known.length !== a.items.length) {
      // Keep the cursor on the same exercise, or the next one that still exists.
      const nextKept = a.items.slice(a.idx).find((it) => data.cards.exercises[it.id]);
      a.items = known; a.rest = null;
      if (!known.length) state.active = null;
      else if (nextKept) a.idx = known.indexOf(nextKept);
      else if (a.stage === 'exercise') { a.idx = known.length - 1; a.stage = known.some((it) => it.sets.length) ? 'stretch' : 'refuel'; }
      else a.idx = known.length - 1;
      save();
    }
  }
  if (!state.active) { go('home'); return; }
  keepAwake(a.stage !== 'summary');
  const view = { warmup: warmupView, exercise: exerciseView, stretch: stretchView, refuel: refuelView, summary: summaryView }[a.stage];
  root.innerHTML = view(a);
  startDemos(root);
  wire(root, a, go);
  if ((a.stage === 'exercise' || a.stage === 'stretch') && a.rest) runRest(root, a, go);
}

function progressDots(a) {
  const stages = ['warmup', 'exercise', 'stretch', 'refuel', 'summary'];
  const names = ['Warm up', 'Workout', 'Stretch', 'Refuel', 'Done'];
  const cur = stages.indexOf(a.stage);
  return `<ol class="flow" aria-label="Workout steps">${names.map((n, i) =>
    `<li class="${i < cur ? 'is-done' : ''} ${i === cur ? 'is-now' : ''}" ${i === cur ? 'aria-current="step"' : ''}>${n}</li>`).join('')}</ol>`;
}

function header(a, title, sub = '') {
  const end = a.stage === 'summary' ? '' : `<button class="btn-text" data-act="end">End</button>`;
  return `
    <header class="topbar">
      <div><p class="eyebrow">${esc(a.label)}</p><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div>
      ${end}
    </header>
    ${progressDots(a)}
    ${a.confirmEnd ? `
      <section class="card confirm" role="alertdialog" aria-label="End workout">
        <p><b>End this workout?</b></p>
        <p class="muted">You can finish now and keep the sets you've done, or throw it away.</p>
        <div class="row"><button class="btn btn--primary" data-act="finish-now">Finish now</button>
        <button class="btn" data-act="keep-going">Keep going</button></div>
        <button class="btn-text danger" data-act="discard">Throw this workout away</button>
      </section>` : ''}`;
}

function warmupView(a) {
  const first = exName(a.items[0]?.id);
  const items = data.cards.warmup.map((w) => {
    const text = w.id === 'practice' ? `1 light practice set: ${first}` : w.text;
    return `
      <label class="check" for="w-${w.id}">
        <input type="checkbox" id="w-${w.id}" data-warm="${w.id}" ${a.warm[w.id] ? 'checked' : ''}>
        <span class="check__box" aria-hidden="true"></span>
        <span><b>${esc(text)}</b><br><span class="muted">${esc(w.hint)}</span></span>
      </label>`;
  }).join('');
  const list = a.items.map((it) => `<li>${esc(exName(it.id))}</li>`).join('');
  return `
    ${header(a, 'Warm up', 'About 5 minutes. Tick them off as you go.')}
    <section class="stack">${items}</section>
    <section class="card"><h3>Today's exercises</h3><ol class="plain-list">${list}</ol></section>
    <button class="btn btn--primary btn--big" data-act="to-exercise">I'm warm. Let's go!</button>`;
}

function restHTML(a) {
  if (!a.rest) return '';
  const card = data.cards.exercises[a.items[a.idx].id];
  return `
    <section class="card rest" aria-live="polite">
      <p class="eyebrow">Rest</p>
      <p class="rest__time" id="rest-time">0:00</p>
      <p class="rest__cue" id="rest-cue">“${esc(card.cues[0])}”</p>
      <div class="row"><button class="btn" data-act="rest-add">+15 s</button><button class="btn" data-act="rest-skip">Skip rest</button></div>
    </section>`;
}

function exerciseView(a) {
  const it = a.items[a.idx];
  const card = data.cards.exercises[it.id];
  const db = data.db.get(it.id);
  const s = suggestion(it.id);
  const done = it.sets.length;
  const last = it.sets[done - 1];
  const wVal = last ? last.w : (card.kind === 'weight' ? s.value : null);
  const rVal = last ? last.r : (card.kind === 'weight' ? REPS : s.value);
  const marks = Array.from({ length: SETS }, (_, i) => `<span class="mark ${i < done ? 'mark--done' : ''}">${i < done ? '✓' : '○'}</span>`).join('');

  let tracker;
  if (it.rating) {
    tracker = '';
  } else if (done >= SETS) {
    tracker = `
      <section class="card rate">
        <h3>How did that feel?</h3>
        <div class="rate__row">
          <button class="btn rate__btn" data-rate="easy">😌<br>Easy</button>
          <button class="btn rate__btn" data-rate="right">🙂<br>Just right</button>
          <button class="btn rate__btn" data-rate="hard">😮‍💨<br>Hard</button>
        </div>
        <p class="muted small">Easy means you could have done 3+ more reps. This sets your weight for next time.</p>
      </section>`;
  } else {
    const wField = card.kind === 'weight' ? `
      <label class="field"><span>Weight (${esc(state.profile.units)})</span>
        <input id="in-w" type="number" inputmode="decimal" step="0.5" min="0" value="${toDisplay(wVal)}" data-kg="${wVal}"></label>` : '';
    const rLabel = card.kind === 'time' ? 'Seconds' : 'Reps';
    const rField = `<label class="field"><span>${rLabel}</span>
        <input id="in-r" type="number" inputmode="numeric" step="1" min="1" value="${rVal}"></label>`;
    tracker = `
      <section class="card tracker" id="tracker">
        <div class="tracker__head"><h3>Set ${done + 1} of ${SETS}</h3><div class="marks" aria-label="${done} of ${SETS} sets done">${marks}</div></div>
        <div class="fields">${wField}${rField}</div>
        ${a.rest ? '' : `<button class="btn btn--primary btn--big" data-act="set-done">Done with this set</button>`}
      </section>`;
  }

  const rest = restHTML(a);

  return `
    ${header(a, esc(card.name), `Exercise ${a.idx + 1} of ${a.items.length}`)}
    ${rest}
    ${demoHTML(db?.images, card.name)}
    <p class="coach"><span aria-hidden="true">🍑</span> ${esc(coachLine(it.id))}</p>
    ${tracker}
    ${stepsHTML(card, card.name)}
    <p class="hint">${esc(card.startHint)}</p>
    ${moreDetailHTML(db)}
    <button class="btn-text" data-act="skip-ex">Skip this exercise</button>`;
}

function stretchList(a) {
  const ids = [];
  for (const it of a.items) {
    if (!it.sets.length) continue;
    const r = regionOf(it.id);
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
        <p class="coach"><span aria-hidden="true">⏱</span> ${esc(c.hold)}. No bouncing.</p>
        ${stepsHTML(c, c.name)}
        <button class="btn ${on ? '' : 'btn--soft'}" data-stretch="${id}">${on ? '✓ Done' : 'Mark as done'}</button>
      </article>`;
  }).join('') || `<p class="card">No stretches needed. Nice and easy!</p>`;
  return `
    ${header(a, 'Stretch', 'About 5 minutes. Hold each one 20–30 seconds.')}
    ${restHTML(a)}
    <section class="stack">${cards}</section>
    <button class="btn btn--primary btn--big" data-act="to-refuel">Next: refuel</button>`;
}

function refuelView(a) {
  const r = data.cards.refuel;
  return `
    ${header(a, 'Refuel', esc(r.hint))}
    <section class="card">
      <h3>${esc(r.title)}</h3>
      <div class="chips">${r.options.map((o) => `<button class="chip ${a.refuel === o ? 'chip--on' : ''}" aria-pressed="${a.refuel === o}" data-refuel="${esc(o)}">${esc(o)}</button>`).join('')}</div>
    </section>
    <button class="btn btn--primary btn--big" data-act="to-summary">See my summary</button>`;
}

function summaryView(a) {
  const rec = state.sessions.find((s) => s.id === a.id);
  if (!rec) return '<p>Saved.</p>';
  const sets = rec.items.reduce((n, it) => n + it.sets.length, 0);
  const mins = Math.max(1, Math.round((new Date(rec.endedAt) - new Date(rec.startedAt)) / 60000));
  const wins = [];
  for (const it of rec.items) {
    const card = data.cards.exercises[it.id];
    if (it.prevUsed != null && it.used > it.prevUsed + 0.01) {
      const d = card.kind === 'weight' ? `+${fmtDelta(it.used - it.prevUsed)}` : `+${it.used - it.prevUsed} ${card.kind === 'time' ? 's' : 'reps'}`;
      wins.push(`${d} on ${card.name.toLowerCase()}! 🎉`);
    }
    if (it.rating === 'easy') wins.push(`Next time: ${fmtValue(card, it.next)} on ${card.name.toLowerCase()} (${stepWord(card)}).`);
  }
  const badges = (a.newBadges || []).map((b) => `<li class="badge badge--on"><span>${b.icon}</span>${esc(b.name)}</li>`).join('');
  return `
    ${header(a, 'Workout done! 🎉', 'You showed up. That is the hardest part.')}
    <section class="stats">
      <div class="stat"><b>${rec.items.length}</b><span>exercises</span></div>
      <div class="stat"><b>${sets}</b><span>sets</span></div>
      <div class="stat"><b>${mins}</b><span>minute${mins === 1 ? '' : 's'}</span></div>
    </section>
    ${wins.length ? `<section class="card"><h3>Wins</h3><ul class="plain-list">${wins.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>` : ''}
    ${badges ? `<section class="card"><h3>New badge!</h3><ul class="badges">${badges}</ul></section>` : ''}
    ${rec.refuel ? `<p class="muted">Refuel: ${esc(rec.refuel)} 😋</p>` : ''}
    <button class="btn btn--primary btn--big" data-act="close">Back to home</button>`;
}

// ---------- actions ----------
function wire(root, a, go) {
  const rerender = () => { save(); renderSession(root, go); };
  root.querySelectorAll('[data-warm]').forEach((el) => el.addEventListener('change', () => { a.warm[el.dataset.warm] = el.checked; save(); }));
  root.querySelectorAll('[data-stretch]').forEach((el) => el.addEventListener('click', () => { const k = el.dataset.stretch; a.stretchDone[k] = !a.stretchDone[k]; rerender(); }));
  root.querySelectorAll('[data-refuel]').forEach((el) => el.addEventListener('click', () => { a.refuel = a.refuel === el.dataset.refuel ? null : el.dataset.refuel; rerender(); }));
  root.querySelectorAll('[data-rate]').forEach((el) => el.addEventListener('click', () => { rate(a, el.dataset.rate); rerender(); window.scrollTo(0, 0); }));

  root.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('click', () => {
    const act = el.dataset.act;
    unlockAudio();
    if (act === 'end') { a.confirmEnd = true; rerender(); window.scrollTo(0, 0); }
    if (act === 'keep-going') { a.confirmEnd = false; rerender(); }
    if (act === 'discard') { state.active = null; save(); keepAwake(false); toast('Workout thrown away.'); go('home'); }
    if (act === 'finish-now') {
      a.confirmEnd = false; a.rest = null;
      if (a.items.some((it) => it.sets.length)) { a.stage = 'stretch'; } else { state.active = null; save(); keepAwake(false); go('home'); return; }
      rerender(); window.scrollTo(0, 0);
    }
    if (act === 'to-exercise') { a.stage = 'exercise'; a.idx = 0; rerender(); window.scrollTo(0, 0); }
    if (act === 'set-done') { setDone(root, a); rerender(); }
    if (act === 'rest-add') { a.rest.endAt += 15000; save(); }
    if (act === 'rest-skip') { a.rest = null; rerender(); }
    if (act === 'skip-ex') { a.rest = null; nextExercise(a); rerender(); window.scrollTo(0, 0); }
    if (act === 'to-refuel') { a.rest = null; a.stage = 'refuel'; rerender(); window.scrollTo(0, 0); }
    if (act === 'to-summary') { finish(a); rerender(); window.scrollTo(0, 0); }
    if (act === 'close') { state.active = null; save(); keepAwake(false); go('home'); }
  }));
}

function setDone(root, a) {
  const it = a.items[a.idx];
  const card = data.cards.exercises[it.id];
  const s = suggestion(it.id);
  const wIn = root.querySelector('#in-w');
  const rIn = root.querySelector('#in-r');
  let w = null;
  if (card.kind === 'weight') {
    // Keep the exact stored kg when she leaves the pre-filled number alone (lb display rounds).
    const pre = parseFloat(wIn?.dataset.kg);
    w = (wIn && !isNaN(pre) && wIn.value === String(toDisplay(pre))) ? pre : (fromDisplay(wIn?.value) ?? s.value);
  }
  let r = parseInt(rIn?.value, 10);
  if (!(r > 0)) r = card.kind === 'weight' ? REPS : s.value;
  it.sets.push({ w, r });
  startRest(a);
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
  if (rating === 'easy') toast(`Next time: ${fmtValue(card, next)} 🎉`);
  else if (hard >= 2) toast('Two hard ones in a row. Next time we go a bit lighter.');
  else toast(rating === 'hard' ? 'Well done for pushing through!' : 'Nice work!');
  nextExercise(a);   // the rest that started after the last set keeps running into the next exercise
}

function nextExercise(a) {
  if (a.idx < a.items.length - 1) { a.idx += 1; return; }
  // The rest from the last set carries on into the stretch screen until it ends or she skips it.
  a.stage = a.items.some((it) => it.sets.length) ? 'stretch' : 'refuel';
}

function finish(a) {
  const before = computeBadges().filter((b) => b.earned).map((b) => b.id);
  const items = a.items.filter((it) => it.sets.length).map((it) => ({
    id: it.id, sets: it.sets, used: it.used ?? (data.cards.exercises[it.id].kind === 'weight' ? it.sets.at(-1).w : it.sets.at(-1).r),
    rating: it.rating, next: it.next, prevUsed: it.prevUsed ?? null,
  }));
  const rec = {
    id: a.id, date: today(new Date(a.startedAt)), startedAt: a.startedAt, endedAt: new Date().toISOString(),
    label: a.label, goal: state.profile.days || 3, regions: [...new Set(items.map((it) => regionOf(it.id)?.id).filter(Boolean))],
    items, refuel: a.refuel,
  };
  if (items.length && !state.sessions.some((s) => s.id === rec.id)) {
    state.sessions.push(rec);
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
      a.rest = null; save(); chime(); toast(a.stage === 'stretch' ? 'Rest over. Time to stretch!' : 'Rest over. Next set!');
      renderSession(root, go);
      return true;
    }
    return false;
  };
  if (tick()) return;
  restTimer = setInterval(tick, 250);
  cueTimer = setInterval(() => {
    cue = (cue + 1) % card.cues.length;
    if (cueEl) cueEl.textContent = `“${card.cues[cue]}”`;
  }, 8000);
}

export function stopTimers() { clearInterval(restTimer); clearInterval(cueTimer); }
