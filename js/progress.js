// Peach Ass · calendar, weekly streak, strength chart, badges.  ✍️ Claude · 2026-12-01
import { state, today, parseDay, weekKey, toDisplay } from './store.js';
import { data, esc, exName } from './ui.js';
import { t, locale } from './i18n.js';

// ---------- streak ----------
function weekCounts() {
  const m = new Map();
  for (const s of state.sessions) {
    const k = weekKey(s.date);
    m.set(k, (m.get(k) || new Set()).add(s.date));
  }
  return m;                     // week -> set of gym days (two sessions on one day count once)
}

// The days-per-week goal that applied in a week: the one saved with that week's last
// workout, so changing the goal in Settings never rewrites the past.
function goalFor(week) {
  let g = null;
  for (const s of state.sessions) if (weekKey(s.date) === week && s.goal) g = s.goal;
  return g || state.profile.days || 3;
}

export function thisWeek() {
  const k = weekKey(today());
  return { done: weekCounts().get(k)?.size || 0, goal: state.profile.days || 3 };
}

// Weeks in a row where she hit her days-per-week goal. The current week only
// adds to the streak once it's hit; it never breaks it while still in progress.
export function weeklyStreak() {
  const counts = weekCounts();
  const hit = (k) => (counts.get(k)?.size || 0) >= goalFor(k);
  const d = parseDay(weekKey(today()));
  let streak = 0;
  if (hit(today(d))) streak++;
  for (;;) {
    d.setDate(d.getDate() - 7);
    if (hit(today(d))) streak++; else break;
  }
  return streak;
}

export function bestStreak() {
  const counts = weekCounts();
  const keys = [...counts.keys()].filter((k) => counts.get(k).size >= goalFor(k)).sort();
  let best = 0; let run = 0; let prev = null;
  for (const k of keys) {
    if (prev) { const p = parseDay(prev); p.setDate(p.getDate() + 7); run = today(p) === k ? run + 1 : 1; } else run = 1;
    best = Math.max(best, run); prev = k;
  }
  return best;
}

// ---------- recovery ----------
// For each region: the last time she logged at least one set of an exercise whose primaryMuscles
// belong to that region (saved workouts only). < 24 h: rest today · 24–48 h: recovering · > 48 h or never: ready.
const HOUR = 3600000;
// Exercises that were in the app before the machine-only list (2026-12-01) can still be in her history or a
// restored backup; their primary muscles (from free-exercise-db) so those workouts still count.
// A Map, so ids from a backup like "constructor" or "__proto__" can't hit inherited object properties.
const LEGACY_MUSCLES = new Map([
  ['Barbell_Hip_Thrust', ['glutes']], ['Side_Lateral_Raise', ['shoulders']], ['Goblet_Squat', ['quadriceps']],
  ['Seated_Dumbbell_Press', ['shoulders']], ['Stiff-Legged_Dumbbell_Deadlift', ['hamstrings']], ['Incline_Push-Up', ['chest']],
  ['Dumbbell_Bicep_Curl', ['biceps']], ['Standing_Calf_Raises', ['calves']],
]);
const musclesOf = (id) => {
  const m = data.db.get(id)?.primaryMuscles ?? LEGACY_MUSCLES.get(id);
  return Array.isArray(m) ? m : [];   // unknown ids just don't count
};
// A workout's time: endedAt if it's a valid date, else startedAt. A time more than an hour in the future is bad
// data (e.g. a wrong phone clock) and is ignored; a few minutes of clock skew counts as "now".
function sessionTime(s, now) {
  for (const v of [s.endedAt, s.startedAt]) {
    const t = typeof v === 'string' ? Date.parse(v) : NaN;
    if (isNaN(t)) continue;
    if (t > now + HOUR) continue;   // out of range: try the next candidate (startedAt)
    return Math.min(t, now);
  }
  return NaN;
}
// Region of a retired exercise, from its old muscles (null if unknown).
export function legacyRegion(id) {
  const m = LEGACY_MUSCLES.get(id);
  if (!Array.isArray(m)) return null;
  return data.cards.regions.find((r) => r.muscles.some((x) => m.includes(x)))?.id || null;
}

export function regionRecovery(now = Date.now()) {
  const last = {};
  for (const s of state.sessions) {
    const when = sessionTime(s, now);
    if (isNaN(when)) continue;
    for (const it of s.items || []) {
      if (!it.sets?.length) continue;
      const muscles = musclesOf(it.id);
      for (const r of data.cards.regions) {
        if (r.muscles.some((m) => muscles.includes(m))) last[r.id] = Math.max(last[r.id] || 0, when);
      }
    }
  }
  const out = {};
  for (const r of data.cards.regions) {
    const hours = last[r.id] ? Math.max(0, (now - last[r.id]) / HOUR) : Infinity;
    // < 24 h rest today · 24 h up to and including 48 h recovering · more than 48 h (or never) ready
    out[r.id] = { state: hours < 24 ? 'rest' : hours <= 48 ? 'recovering' : 'ready', hours, last: last[r.id] || null };
  }
  return out;
}

export function recoveryText(r) {
  if (r.state === 'ready') return t('rec.ready');
  if (r.state === 'recovering') return t('rec.recovering', { d: Math.floor(r.hours / 24) });
  return r.hours < 1 ? t('rec.restNow') : t('rec.rest', { h: Math.floor(r.hours) });
}

// Up to 3 ready regions to suggest: the ones trained longest ago (or never) first, then in body-map order.
export function readyRegions(max = 3) {
  const rec = regionRecovery();
  return data.cards.regions
    .map((r, i) => ({ r, i, last: rec[r.id].last || 0 }))
    .filter(({ r }) => rec[r.id].state === 'ready')
    .sort((a, b) => a.last - b.last || a.i - b.i)
    .slice(0, max).map(({ r }) => r);
}

// ---------- badges ----------
export function computeBadges() {
  const n = state.sessions.length;
  const regions = new Set(state.sessions.flatMap((s) => s.regions || []));
  const allRegions = data.cards.regions.map((r) => r.id);
  const increased = state.sessions.some((s) => s.items.some((it) => data.cards.exercises[it.id]?.kind === 'weight' && it.prevUsed != null && it.used > it.prevUsed + 0.01));
  return [
    { id: 'first', icon: '🌱', name: t('b.first'), hint: t('b.first.h'), earned: n >= 1 },
    { id: 'five', icon: '🖐️', name: t('b.five'), hint: t('b.of', { n: Math.min(n, 5), of: 5 }), earned: n >= 5 },
    { id: 'ten', icon: '🔟', name: t('b.ten'), hint: t('b.of', { n: Math.min(n, 10), of: 10 }), earned: n >= 10 },
    { id: 'streak4', icon: '🔥', name: t('b.streak4'), hint: t('b.streak4.h'), earned: bestStreak() >= 4 },
    { id: 'heavier', icon: '🏋️‍♀️', name: t('b.heavier'), hint: t('b.heavier.h'), earned: increased },
    { id: 'explorer', icon: '🗺️', name: t('b.explorer'), hint: t('b.explorer.h', { n: allRegions.filter((r) => regions.has(r)).length, of: allRegions.length }), earned: allRegions.every((r) => regions.has(r)) },
  ];
}

// ---------- calendar ----------
let shownMonth = null;

function calendarHTML() {
  const now = new Date();
  const m = shownMonth || new Date(now.getFullYear(), now.getMonth(), 1);
  const days = new Set(state.sessions.map((s) => s.date));
  const first = new Date(m.getFullYear(), m.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const todayKey = today();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  let inMonth = 0;
  for (let d = 1; d <= count; d++) {
    const k = today(new Date(m.getFullYear(), m.getMonth(), d));
    const on = days.has(k); if (on) inMonth++;
    cells.push(`<span class="day ${on ? 'day--gym' : ''} ${k === todayKey ? 'day--today' : ''}" ${on ? `aria-label="${t('pr.gymDay', { d })}"` : ''}>${d}</span>`);
  }
  const title = m.toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
  return `
    <section class="card cal">
      <div class="cal__head">
        <button class="icon-btn" data-cal="-1" aria-label="${t('pr.prev')}">‹</button>
        <h3>${esc(title)}</h3>
        <button class="icon-btn" data-cal="1" aria-label="${t('pr.next')}">›</button>
      </div>
      <div class="cal__grid" aria-hidden="false">
        ${t('pr.days').map((x) => `<b>${x}</b>`).join('')}
        ${cells.join('')}
      </div>
      <p class="muted small">${t('pr.month', { n: inMonth })}</p>
    </section>`;
}

// ---------- chart ----------
let chartEx = null;

function chartHTML() {
  const ids = Object.keys(state.ex).filter((id) => state.ex[id].log?.length && data.cards.exercises[id]);
  if (!ids.length) {
    return `<section class="card"><h3>${t('pr.strength')}</h3><p class="muted">${t('pr.empty')}</p></section>`;
  }
  if (!ids.includes(chartEx)) chartEx = ids[0];
  const card = data.cards.exercises[chartEx];
  const log = state.ex[chartEx].log;
  const unit = card.kind === 'weight' ? state.profile.units : card.kind === 'time' ? t('unit.s') : t('unit.reps');
  const ys = log.map((l) => (card.kind === 'weight' ? toDisplay(l.used) : l.used));
  const W = 320; const H = 180; const L = 40; const R = 14; const T = 14; const B = 30;
  let lo = Math.min(...ys); let hi = Math.max(...ys);
  if (lo === hi) { lo = Math.max(0, lo - 5); hi += 5; }
  const pad = (hi - lo) * 0.15; lo = Math.max(0, lo - pad); hi += pad;
  const x = (i) => L + (log.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (log.length - 1));
  const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => Math.round(v));
  const pts = ys.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${x(0).toFixed(1)},${H - B} ${pts} ${x(ys.length - 1).toFixed(1)},${H - B}`;
  const fmtD = (s) => parseDay(s).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  const lastI = ys.length - 1;
  return `
    <section class="card">
      <h3>${t('pr.strength')}</h3>
      <label class="field"><span>${t('pr.exercise')}</span>
        <select id="chart-ex">${ids.map((id) => `<option value="${esc(id)}" ${id === chartEx ? 'selected' : ''}>${esc(exName(id))}</option>`).join('')}</select>
      </label>
      <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('pr.chartLabel', { name: card.name, a: ys[0], b: ys[lastI], u: unit }))}">
        ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="chart__grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="chart__label">${v}</text>`).join('')}
        <polygon points="${area}" class="chart__area"/>
        <polyline points="${pts}" class="chart__line" fill="none"/>
        ${ys.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="${i === lastI ? 5 : 3}" class="${i === lastI ? 'chart__end' : 'chart__dot'}"/>`).join('')}
        <text x="${x(0)}" y="${H - 8}" text-anchor="${log.length === 1 ? 'middle' : 'start'}" class="chart__label">${esc(fmtD(log[0].date))}</text>
        ${log.length > 1 ? `<text x="${x(lastI)}" y="${H - 8}" text-anchor="end" class="chart__label">${esc(fmtD(log[lastI].date))}</text>` : ''}
      </svg>
      <p class="muted small">${t('pr.chartNote', { what: t(`pr.what.${card.kind}`), u: esc(unit), v: ys[lastI] })}</p>
    </section>`;
}

export function renderProgress(root) {
  const streak = weeklyStreak();
  const wk = thisWeek();
  const badges = computeBadges();
  root.innerHTML = `
    <header class="topbar"><div><h1>${t('pr.title')}</h1><p class="muted">${t('pr.sub')}</p></div></header>
    <section class="stats">
      <div class="stat"><b>${state.sessions.length}</b><span>${t('pr.workouts')}</span></div>
      <div class="stat"><b>${wk.done}/${wk.goal}</b><span>${t('pr.week')}</span></div>
      <div class="stat"><b>${streak}</b><span>${t('pr.streak')}</span></div>
    </section>
    ${calendarHTML()}
    ${chartHTML()}
    <section class="card">
      <h3>${t('pr.badges')}</h3>
      <ul class="badges">${badges.map((b) => `<li class="badge ${b.earned ? 'badge--on' : ''}"><span aria-hidden="true">${b.icon}</span><b>${esc(b.name)}</b><small>${b.earned ? t('pr.earned') : esc(b.hint)}</small></li>`).join('')}</ul>
    </section>`;
  root.querySelectorAll('[data-cal]').forEach((b) => b.addEventListener('click', () => {
    const now = new Date();
    const m = shownMonth || new Date(now.getFullYear(), now.getMonth(), 1);
    shownMonth = new Date(m.getFullYear(), m.getMonth() + Number(b.dataset.cal), 1);
    renderProgress(root);
  }));
  root.querySelector('#chart-ex')?.addEventListener('change', (e) => { chartEx = e.target.value; renderProgress(root); });
}
