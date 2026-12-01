// Peach Ass · 公主 mode: warm cheer lines from data/cheers.json.  ✍️ Claude · 2026-12-01
// Lines are picked at random from the group for the moment, never the same line twice in a row
// (the last line per group is remembered in her saved data). With 公主 mode off, every call returns
// null and the app shows its plain messages. A group with no lines in the app's language uses the
// other language (that is how "teaseGlutes", English only, always shows in English).
import { state, save } from './store.js';
import { data } from './ui.js';
import { getLang } from './i18n.js';

export const princessOn = () => state.profile.princess !== false;
// 調皮模式 / Cheeky mode: the glute-day tease. Only while 公主 mode is on.
export const cheekyOn = () => princessOn() && state.profile.cheeky !== false;

const lines = (group) => {
  const g = data.cheers?.[group];
  if (!g || typeof g !== 'object') return [];
  const pick = (l) => (Array.isArray(g[l]) ? g[l].filter((x) => typeof x === 'string' && x.trim()) : []);
  const mine = pick(getLang());
  return mine.length ? mine : pick(getLang() === 'zh' ? 'en' : 'zh');
};

export function cheer(group, vars = {}) {
  if (!princessOn()) return null;
  const list = lines(group);
  if (!list.length) return null;
  const last = state.cheerLast?.[group];
  const choices = list.length > 1 ? list.filter((x) => x !== last) : list;
  const line = choices[Math.floor(Math.random() * choices.length)];
  state.cheerLast = { ...(state.cheerLast || {}), [group]: line };
  save();
  const name = (state.profile.name || '').trim();
  return line
    .replace(/\{name\}/g, name)
    .replace(/\{delta\}/g, vars.delta ?? '')
    .replace(/\{n\}/g, vars.n ?? '')
    .replace(/\s{2,}/g, ' ').trim();
}
