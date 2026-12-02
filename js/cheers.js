// Peach Ass · 公主 mode: warm cheer lines from data/cheers.json.  ✍️ Claude · 2026-12-01
// A line is picked at random from the group for the moment, never the same line twice in a row
// (the last pick per group is remembered in her saved data). What gets stored on a workout is the
// pick itself ({ group, i, vars }), not the text, so it is drawn again with the current language
// and switches: turning 公主 mode or Cheeky mode off hides lines already on screen.
// A group with no lines in the app's language uses the other language (that is how "teaseGlutes",
// English only, always shows in English).
import { state, save, today } from './store.js';
import { data } from './ui.js';
import { getLang } from './i18n.js';
import { princessLocked } from './server.js';

// Her own switch, unless Eason has locked princess mode from his server (Queue #70).
export const princessOn = () => state.profile.princess !== false && !princessLocked();
// 調皮模式 / Cheeky mode: the glute-day tease. Only while 公主 mode is on.
// Cheeky mode has no switch any more (Eason, 2026-12-01): the glute-day tease is always part of princess mode.
export const cheekyOn = () => princessOn();

function lines(group) {
  const g = data.cheers?.[group];
  if (!g || typeof g !== 'object') return [];
  const pick = (l) => (Array.isArray(g[l]) ? g[l].filter((x) => typeof x === 'string' && x.trim()) : []);
  const mine = pick(getLang());
  return mine.length ? mine : pick(getLang() === 'zh' ? 'en' : 'zh');
}

function fill(line, vars = {}) {
  const name = (state.profile.name || '').trim();
  return line
    .replace(/\{name\}/g, name)
    .replace(/\{delta\}/g, vars.delta ?? '')
    .replace(/\{n\}/g, vars.n ?? '')
    .replace(/\s{2,}/g, ' ').trim();
}

// Pick a line for a moment. Returns a small reference to keep, or null (公主 mode off / no lines).
export function pickCheer(group, vars = {}) {
  if (!princessOn()) return null;
  const list = lines(group);
  if (!list.length) return null;
  // The last pick is kept as an index, so it is excluded in whatever language the line is shown now.
  const lastI = state.cheerLast?.[group];
  const avoid = Number.isInteger(lastI) && lastI >= 0 ? lastI % list.length : -1;
  let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && i === avoid) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
  state.cheerLast = { ...(state.cheerLast || {}), [group]: i };
  save();
  return { group, i, vars };
}

// Draw a kept pick with the current language and switches (null when it shouldn't show).
export function cheerText(ref) {
  if (!ref || typeof ref !== 'object' || !princessOn()) return null;
  if (ref.group === 'teaseGlutes' && !cheekyOn()) return null;
  const list = lines(ref.group);
  if (!list.length) return null;
  const i = Number.isInteger(ref.i) && ref.i >= 0 ? ref.i % list.length : 0;
  return fill(list[i], ref.vars || {});
}

// For a passing moment (a toast): pick and draw in one go.
export const cheer = (group, vars = {}) => cheerText(pickCheer(group, vars));

// Home moments (rest day, welcome back) keep one line for the whole day instead of changing on every visit.
export function cheerOfTheDay(group) {
  if (!princessOn()) return null;
  const day = today();
  const kept = state.cheerDay?.[group];
  const ref = kept && kept.day === day ? kept.ref : pickCheer(group);
  if (!kept || kept.day !== day) { state.cheerDay = { ...(state.cheerDay || {}), [group]: { day, ref } }; save(); }
  return cheerText(ref);
}
