// Peach Ass · local storage, units, backup.  ✍️ Claude · 2026-12-01
// Everything lives on her phone in localStorage under one key. Weights are stored in kg.
import { t } from './i18n.js';

const KEY = 'peach-ass-v1';

function blank() {
  return {
    version: 1,
    onboarded: false,
    profile: { name: '', goal: '', days: 3, rest: 60, units: 'kg', lang: 'zh' },
    favourites: [],
    selected: [],        // body-map regions picked for "Build my workout"
    ex: {},              // per exercise: { working, hard, log: [{ date, used, rating }] }
    sessions: [],        // finished workouts
    active: null,        // workout in progress
  };
}

let memory = null;       // fallback when localStorage is blocked

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalise(JSON.parse(raw));
  } catch (_) { /* private mode or blocked */ }
  return memory || blank();
}

function normalise(s) {
  const b = blank();
  if (!s || typeof s !== 'object') return b;
  const p = { ...b.profile, ...(s.profile && typeof s.profile === 'object' ? s.profile : {}) };
  const profile = {
    name: typeof p.name === 'string' ? p.name.slice(0, 40) : '',
    goal: ['Tone up', 'Get stronger', 'General fitness'].includes(p.goal) ? p.goal : '',
    days: [2, 3, 4].includes(Number(p.days)) ? Number(p.days) : 3,
    rest: [45, 60, 75, 90, 120].includes(Number(p.rest)) ? Number(p.rest) : 60,
    units: p.units === 'lb' ? 'lb' : 'kg',
    lang: p.lang === 'en' ? 'en' : 'zh',
    princess: p.princess !== false,   // 公主模式, on by default
    cheeky: true,                     // 調皮模式 (glute-day tease): always on with princess mode, no switch (Eason, 2026-12-01)
  };
  const sessions = Array.isArray(s.sessions) ? s.sessions : [];
  const ex = s.ex && typeof s.ex === 'object' && !Array.isArray(s.ex) ? s.ex : {};
  for (const rec of Object.values(ex)) if (rec && !(Number.isInteger(rec.hard) && rec.hard >= 0)) rec.hard = 0;
  // Older workouts saved without a weekly goal get today's goal written in once,
  // so later changes in Settings never rewrite past weeks.
  for (const x of sessions) if (x && ![2, 3, 4].includes(x.goal)) x.goal = profile.days;
  return {
    ...b, ...s,
    profile,
    favourites: Array.isArray(s.favourites) ? s.favourites : [],
    selected: Array.isArray(s.selected) ? s.selected : [],
    cheerLast: s.cheerLast && typeof s.cheerLast === 'object' && !Array.isArray(s.cheerLast) ? s.cheerLast : {},
    cheerDay: s.cheerDay && typeof s.cheerDay === 'object' && !Array.isArray(s.cheerDay) ? s.cheerDay : {},
    // Coach chat (last 30 messages; the phone keeps it, so it is in backups).
    coachChat: Array.isArray(s.coachChat) ? s.coachChat.filter((m) => m && (m.role === 'user' || m.role === 'coach') && typeof m.text === 'string' && m.text)
      .slice(-30).map((m) => ({ role: m.role, text: m.text.slice(0, 4000), at: typeof m.at === 'string' ? m.at : null })) : [],
    ex,
    sessions,
  };
}

export const state = read();

// Goes up on every save, so a restore can tell whether anything changed while it waited.
let saves = 0;
export const saveStamp = () => saves;

export function save() {
  saves++;
  memory = state;
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (_) {
    try { window.dispatchEvent(new CustomEvent('peach-save-failed')); } catch (__) { /* no window (tests) */ }
    return false;
  }
}

function swapState(n) {
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, n);
}

// Replaces everything, but only if it can be stored; otherwise the old data stays.
export function replaceAll(next) {
  const before = JSON.parse(JSON.stringify(state));
  swapState(normalise(next));
  if (!save()) {
    swapState(before); memory = before;
    throw new Error(t('err.storage'));
  }
}

export function resetAll() { replaceAll(blank()); }

// ---------- backup ----------
export function backupText() {
  return JSON.stringify({ app: 'peach-ass', exportedAt: new Date().toISOString(), ...state }, null, 1);
}

export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch (_) { throw new Error(t('err.json')); }
  if (!data || data.app !== 'peach-ass' || data.version !== 1 || !Array.isArray(data.sessions)) {
    throw new Error(t('err.notBackup'));
  }
  const bad = () => { throw new Error(t('err.damaged')); };
  const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const isNum = (n) => typeof n === 'number' && isFinite(n);
  if (data.profile != null && (typeof data.profile !== 'object' || Array.isArray(data.profile))) bad();
  if (data.profile?.units != null && !['kg', 'lb'].includes(data.profile.units)) bad();
  if (data.profile?.lang != null && !['en', 'zh'].includes(data.profile.lang)) bad();
  for (const s of data.sessions) {
    if (!s || typeof s !== 'object' || !isDay(s.date) || typeof s.startedAt !== 'string' || !Array.isArray(s.items)) bad();
    for (const it of s.items) {
      if (!it || typeof it.id !== 'string' || !Array.isArray(it.sets)) bad();
      if (it.used != null && !isNum(it.used)) bad();
      for (const set of it.sets) if (!set || typeof set !== 'object' || (set.w != null && !isNum(set.w)) || !isNum(set.r)) bad();
    }
  }
  if (data.ex != null) {
    if (typeof data.ex !== 'object' || Array.isArray(data.ex)) bad();
    for (const rec of Object.values(data.ex)) {
      if (!rec || !isNum(rec.working) || !Array.isArray(rec.log)) bad();
      if (rec.hard != null && !(Number.isInteger(rec.hard) && rec.hard >= 0)) bad();
      for (const l of rec.log) if (!l || !isDay(l.date) || !isNum(l.used)) bad();
    }
  }
  if (data.favourites != null && (!Array.isArray(data.favourites) || data.favourites.some((f) => typeof f !== 'string'))) bad();
  if (data.selected != null && (!Array.isArray(data.selected) || data.selected.some((f) => typeof f !== 'string'))) bad();
  if (data.coachChat != null && !Array.isArray(data.coachChat)) bad();   // entries are cleaned on load
  delete data.app; delete data.exportedAt;
  data.active = null;          // never restore a half-finished workout
  return data;
}

// ---------- dates ----------
export function today(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function parseDay(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function weekKey(dayStr) {           // Monday of that week, as YYYY-MM-DD
  const d = parseDay(dayStr);
  const shift = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - shift);
  return today(d);
}

// ---------- units ----------
const LB = 2.20462;
export function fmtWeight(kg, units = state.profile.units) {
  if (kg == null || isNaN(kg)) return '';
  if (units === 'lb') return `${Math.round(kg * LB)} lb`;
  return `${Math.round(kg * 10) / 10} kg`;
}
export function toDisplay(kg, units = state.profile.units) {
  if (kg == null || isNaN(kg)) return '';
  return units === 'lb' ? Math.round(kg * LB) : Math.round(kg * 10) / 10;
}
export function fromDisplay(v, units = state.profile.units) {
  const n = parseFloat(String(v).replace(',', '.'));
  if (isNaN(n) || n < 0) return null;
  return units === 'lb' ? n / LB : n;
}
export function fmtDelta(kg, units = state.profile.units) {
  return units === 'lb' ? `${Math.max(1, Math.round(kg * LB))} lb` : `${Math.round(kg * 10) / 10} kg`;
}
