// Peach Ass · calendar, weekly streak, strength chart, badges.  ✍️ Claude · 2026-12-01
import { state, today, parseDay, weekKey, toDisplay } from './store.js';
import { data, esc, exName } from './ui.js';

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

// ---------- badges ----------
export function computeBadges() {
  const n = state.sessions.length;
  const regions = new Set(state.sessions.flatMap((s) => s.regions || []));
  const allRegions = data.cards.regions.map((r) => r.id);
  const increased = state.sessions.some((s) => s.items.some((it) => data.cards.exercises[it.id]?.kind === 'weight' && it.prevUsed != null && it.used > it.prevUsed + 0.01));
  return [
    { id: 'first', icon: '🌱', name: 'First workout', hint: 'Finish your first workout', earned: n >= 1 },
    { id: 'five', icon: '🖐️', name: '5 workouts', hint: `${Math.min(n, 5)} of 5`, earned: n >= 5 },
    { id: 'ten', icon: '🔟', name: '10 workouts', hint: `${Math.min(n, 10)} of 10`, earned: n >= 10 },
    { id: 'streak4', icon: '🔥', name: '4-week streak', hint: 'Hit your goal 4 weeks in a row', earned: bestStreak() >= 4 },
    { id: 'heavier', icon: '🏋️‍♀️', name: 'First weight increase', hint: 'Lift more than last time', earned: increased },
    { id: 'explorer', icon: '🗺️', name: 'Tried every body region', hint: `${allRegions.filter((r) => regions.has(r)).length} of ${allRegions.length} regions`, earned: allRegions.every((r) => regions.has(r)) },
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
  const t = today();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  let inMonth = 0;
  for (let d = 1; d <= count; d++) {
    const k = today(new Date(m.getFullYear(), m.getMonth(), d));
    const on = days.has(k); if (on) inMonth++;
    cells.push(`<span class="day ${on ? 'day--gym' : ''} ${k === t ? 'day--today' : ''}" ${on ? 'aria-label="' + d + ', gym day"' : ''}>${d}</span>`);
  }
  const title = m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  return `
    <section class="card cal">
      <div class="cal__head">
        <button class="icon-btn" data-cal="-1" aria-label="Previous month">‹</button>
        <h3>${esc(title)}</h3>
        <button class="icon-btn" data-cal="1" aria-label="Next month">›</button>
      </div>
      <div class="cal__grid" aria-hidden="false">
        ${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<b>${x}</b>`).join('')}
        ${cells.join('')}
      </div>
      <p class="muted small">${inMonth} gym day${inMonth === 1 ? '' : 's'} this month 🍑</p>
    </section>`;
}

// ---------- chart ----------
let chartEx = null;

function chartHTML() {
  const ids = Object.keys(state.ex).filter((id) => state.ex[id].log?.length && data.cards.exercises[id]);
  if (!ids.length) {
    return `<section class="card"><h3>Strength</h3><p class="muted">Finish a workout and your progress shows up here.</p></section>`;
  }
  if (!ids.includes(chartEx)) chartEx = ids[0];
  const card = data.cards.exercises[chartEx];
  const log = state.ex[chartEx].log;
  const unit = card.kind === 'weight' ? state.profile.units : card.kind === 'time' ? 's' : 'reps';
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
  const fmtD = (s) => parseDay(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const lastI = ys.length - 1;
  return `
    <section class="card">
      <h3>Strength</h3>
      <label class="field"><span>Exercise</span>
        <select id="chart-ex">${ids.map((id) => `<option value="${esc(id)}" ${id === chartEx ? 'selected' : ''}>${esc(exName(id))}</option>`).join('')}</select>
      </label>
      <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(card.name)}: from ${ys[0]} to ${ys[lastI]} ${esc(unit)}">
        ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="chart__grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="chart__label">${v}</text>`).join('')}
        <polygon points="${area}" class="chart__area"/>
        <polyline points="${pts}" class="chart__line" fill="none"/>
        ${ys.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="${i === lastI ? 5 : 3}" class="${i === lastI ? 'chart__end' : 'chart__dot'}"/>`).join('')}
        <text x="${x(0)}" y="${H - 8}" text-anchor="${log.length === 1 ? 'middle' : 'start'}" class="chart__label">${esc(fmtD(log[0].date))}</text>
        ${log.length > 1 ? `<text x="${x(lastI)}" y="${H - 8}" text-anchor="end" class="chart__label">${esc(fmtD(log[lastI].date))}</text>` : ''}
      </svg>
      <p class="muted small">Working ${card.kind === 'weight' ? 'weight' : esc(unit)} each time (${esc(unit)}). Latest: <b>${ys[lastI]} ${esc(unit)}</b>.</p>
    </section>`;
}

export function renderProgress(root) {
  const streak = weeklyStreak();
  const wk = thisWeek();
  const badges = computeBadges();
  root.innerHTML = `
    <header class="topbar"><div><h1>Progress</h1><p class="muted">Every visit counts.</p></div></header>
    <section class="stats">
      <div class="stat"><b>${state.sessions.length}</b><span>workouts</span></div>
      <div class="stat"><b>${wk.done}/${wk.goal}</b><span>this week</span></div>
      <div class="stat"><b>${streak}</b><span>week streak 🔥</span></div>
    </section>
    ${calendarHTML()}
    ${chartHTML()}
    <section class="card">
      <h3>Badges</h3>
      <ul class="badges">${badges.map((b) => `<li class="badge ${b.earned ? 'badge--on' : ''}"><span aria-hidden="true">${b.icon}</span><b>${esc(b.name)}</b><small>${b.earned ? 'Earned!' : esc(b.hint)}</small></li>`).join('')}</ul>
    </section>`;
  root.querySelectorAll('[data-cal]').forEach((b) => b.addEventListener('click', () => {
    const now = new Date();
    const m = shownMonth || new Date(now.getFullYear(), now.getMonth(), 1);
    shownMonth = new Date(m.getFullYear(), m.getMonth() + Number(b.dataset.cal), 1);
    renderProgress(root);
  }));
  root.querySelector('#chart-ex')?.addEventListener('change', (e) => { chartEx = e.target.value; renderProgress(root); });
}
