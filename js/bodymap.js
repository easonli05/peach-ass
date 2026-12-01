// Peach Ass · body map: anatomical shapes coloured by recovery, names beside the figure.  ✍️ Claude · 2026-12-01
// Shapes: react-body-highlighter (MIT), see js/bodydata.js. Names are real buttons in two columns
// (≥15px text, ≥44×44 targets) with thin lead lines to their muscle, laid out so they never overlap.
import { state, save } from './store.js';
import { data, esc } from './ui.js';
import { t } from './i18n.js';
import { BODY } from './bodydata.js';
import { regionRecovery, recoveryText } from './progress.js';

// Which column each region's name sits in, per view.
const COLUMNS = {
  front: { L: ['shoulders', 'arms', 'quads', 'calves'], R: ['chest', 'core', 'inner-thighs'] },
  back: { L: ['shoulders', 'arms', 'glutes', 'calves'], R: ['upper-back', 'lower-back', 'inner-thighs', 'hamstrings'] },
};
const VB = { x: -10, y: -10, w: 1020, h: 2220 };

const pts = (p) => p.trim().split(/\s+/).map(Number);
function polyInfo(p) {
  const n = pts(p); let a = 0; let cx = 0; let cy = 0;
  for (let i = 0; i < n.length; i += 2) {
    const x0 = n[i]; const y0 = n[i + 1]; const x1 = n[(i + 2) % n.length]; const y1 = n[(i + 3) % n.length];
    const f = x0 * y1 - x1 * y0; a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
  }
  a /= 2;
  if (Math.abs(a) < 1e-6) { const xs = n.filter((_, i) => i % 2 === 0); const ys = n.filter((_, i) => i % 2); return { area: 0, x: xs.reduce((s, v) => s + v, 0) / xs.length, y: ys.reduce((s, v) => s + v, 0) / ys.length }; }
  return { area: Math.abs(a), x: cx / (6 * a), y: cy / (6 * a) };
}
// Anchor for a region's lead line: centre of its largest shape on that side of the figure.
function anchor(view, regionId, col) {
  let best = null;
  for (const m of BODY[view]) {
    if (m.r !== regionId) continue;
    for (const p of m.p) {
      const i = polyInfo(p);
      if ((col === 'L') !== (i.x < 500)) continue;
      if (!best || i.area > best.area) best = i;
    }
  }
  return best;
}

let side = 'front';
let layoutObserver = null;

export function renderBodyMap(root, go) {
  const regions = data.cards.regions;
  const byId = Object.fromEntries(regions.map((r) => [r.id, r]));
  const sel = new Set(state.selected);
  const rec = regionRecovery();
  const name = (r) => r.label.replace(' 🍑', '');

  const shapes = BODY[side].map((m) => {
    const polys = m.p.map((p) => `<polygon points="${p}"/>`).join('');
    if (!m.r) return `<g class="m m--base">${polys}</g>`;
    return `<g class="m m--${rec[m.r].state} ${sel.has(m.r) ? 'is-picked' : ''}" data-shape="${m.r}">${polys}</g>`;
  }).join('');

  const labels = (col) => COLUMNS[side][col].map((id) => {
    const r = byId[id]; const st = rec[id];
    return `<button class="bm__label bm__label--${col} ${sel.has(id) ? 'is-picked' : ''}" data-region="${id}" data-col="${col}" type="button">
      <span class="bm__name">${esc(name(r))}</span>
      <span class="bm__status"><i class="bm__dot bm__dot--${st.state}" aria-hidden="true"></i>${esc(recoveryText(st))}</span>
    </button>`;
  }).join('');

  const list = regions.map((r) => `
    <li class="region-row ${sel.has(r.id) ? 'is-picked' : ''}">
      <button class="region-row__pick" data-pick="${r.id}" aria-pressed="${sel.has(r.id)}" aria-label="${esc(t('map.add', { name: name(r) }))}">${sel.has(r.id) ? '✓' : '+'}</button>
      <a class="region-row__go" href="#/muscle/${r.id}"><span class="region-row__text"><span>${esc(r.label)} <span class="muted small">${t(`map.side.${r.side}`)}</span></span>
        <span class="bm__status"><i class="bm__dot bm__dot--${rec[r.id].state}" aria-hidden="true"></i>${esc(recoveryText(rec[r.id]))}</span></span><span aria-hidden="true">›</span></a>
    </li>`).join('');

  root.innerHTML = `
    <header class="topbar"><div><h1>${t('map.title')}</h1><p class="muted">${t('map.sub')}</p></div></header>
    <div class="seg" role="group" aria-label="${t('map.title')}">
      <button type="button" aria-pressed="${side === 'front'}" data-side="front">${t('map.front')}</button>
      <button type="button" aria-pressed="${side === 'back'}" data-side="back">${t('map.back')}</button>
    </div>
    <figure class="bm" aria-label="${side === 'front' ? t('map.frontOf') : t('map.backOf')}">
      <div class="bm__col bm__col--L">${labels('L')}</div>
      <div class="bm__fig"><svg viewBox="${VB.x} ${VB.y} ${VB.w} ${VB.h}" aria-hidden="true">${shapes}</svg></div>
      <div class="bm__col bm__col--R">${labels('R')}</div>
      <svg class="bm__lines" aria-hidden="true"></svg>
    </figure>
    <ul class="bm__legend" aria-label="${t('rec.legendTitle')}">
      ${['ready', 'recovering', 'rest'].map((k) => `<li><i class="bm__dot bm__dot--${k}" aria-hidden="true"></i>${t(`rec.legend.${k}`)}</li>`).join('')}
    </ul>
    <p class="muted small center">${t('rec.legendNote')}</p>
    ${sel.size ? `<div class="build-bar"><span>${t('map.picked', { n: sel.size })}</span><button class="btn btn--primary" data-act="build">${t('map.build')}</button></div>` : ''}
    <section class="card">
      <h3>${t('map.all')}</h3>
      <p class="muted small">${t('map.allSub')}</p>
      <ul class="region-list">${list}</ul>
    </section>`;

  const open = (id, el) => { el?.classList.add('is-tapped'); setTimeout(() => go(`muscle/${id}`), 200); };
  const refocus = (sel) => root.querySelector(sel)?.focus({ preventScroll: true });
  root.querySelectorAll('[data-side]').forEach((b) => b.addEventListener('click', () => { side = b.dataset.side; renderBodyMap(root, go); refocus(`[data-side="${side}"]`); }));
  root.querySelectorAll('.bm__label').forEach((b) => b.addEventListener('click', () => open(b.dataset.region, b)));
  root.querySelectorAll('[data-shape]').forEach((g) => g.addEventListener('click', () => open(g.dataset.shape, g)));
  root.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => { const id = b.dataset.pick; togglePick(id); renderBodyMap(root, go); refocus(`[data-pick="${id}"]`); }));
  root.querySelector('[data-act="build"]')?.addEventListener('click', () => go('build'));

  const fig = root.querySelector('.bm');
  layout(fig);
  layoutObserver?.disconnect();
  if ('ResizeObserver' in window) { layoutObserver = new ResizeObserver(() => layout(fig)); layoutObserver.observe(fig); }
}

// Place each name next to its muscle, push apart names that would overlap, then draw the lead lines.
function layout(fig) {
  if (!fig || !document.contains(fig)) { layoutObserver?.disconnect(); return; }
  const box = fig.getBoundingClientRect();
  const svg = fig.querySelector('.bm__fig svg').getBoundingClientRect();
  const sx = svg.width / VB.w; const sy = svg.height / VB.h;
  const toPx = (a) => ({ x: svg.left - box.left + (a.x - VB.x) * sx, y: svg.top - box.top + (a.y - VB.y) * sy });
  let height = svg.height;
  const lines = [];
  for (const col of ['L', 'R']) {
    const items = [...fig.querySelectorAll(`.bm__label--${col}`)].map((el) => {
      const a = anchor(side, el.dataset.region, col);
      return { el, a: a ? toPx(a) : { x: col === 'L' ? 0 : box.width, y: 0 }, h: el.offsetHeight };
    }).sort((p, q) => p.a.y - q.a.y);
    let y = 0;
    for (const it of items) { it.top = Math.max(y, it.a.y - it.h / 2); y = it.top + it.h + 6; }
    height = Math.max(height, y);
    for (const it of items) {
      it.el.style.top = `${it.top}px`;
      const r = it.el.getBoundingClientRect();
      const ex = col === 'L' ? r.right - box.left : r.left - box.left;
      lines.push(`<line x1="${ex.toFixed(1)}" y1="${(it.top + it.h / 2).toFixed(1)}" x2="${it.a.x.toFixed(1)}" y2="${it.a.y.toFixed(1)}"/><circle cx="${it.a.x.toFixed(1)}" cy="${it.a.y.toFixed(1)}" r="3"/>`);
    }
  }
  fig.style.height = `${Math.ceil(height)}px`;
  const ov = fig.querySelector('.bm__lines');
  ov.setAttribute('viewBox', `0 0 ${box.width.toFixed(1)} ${Math.ceil(height)}`);
  ov.innerHTML = lines.join('');
}

export function togglePick(id) {
  const i = state.selected.indexOf(id);
  if (i >= 0) state.selected.splice(i, 1); else state.selected.push(id);
  save();
}
export function setSide(s) { side = s; }
