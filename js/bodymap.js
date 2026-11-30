// Peach Ass · SVG body map.  ✍️ Claude · 2026-12-01
// A friendly, simple figure in a 200 × 420 box. Region shapes are drawn large
// enough that, at the on-screen size (~1.5×), every tap target is 44 pt or more.
import { state, save } from './store.js';
import { data, esc } from './ui.js';
import { t } from './i18n.js';

// Non-tappable body parts (the "skin").
const BASE = `
  <circle cx="100" cy="36" r="22"/>
  <rect x="91" y="54" width="18" height="16" rx="6"/>
  <path d="M58 80 Q100 64 142 80 C146 112 136 150 132 178 C134 190 137 198 137 206 L63 206 C63 198 66 190 68 178 C64 150 54 112 58 80 Z"/>
  <rect x="38" y="80" width="24" height="76" rx="12"/>
  <rect x="138" y="80" width="24" height="76" rx="12"/>
  <rect x="34" y="150" width="22" height="66" rx="11"/>
  <rect x="144" y="150" width="22" height="66" rx="11"/>
  <ellipse cx="44" cy="222" rx="9" ry="11"/>
  <ellipse cx="156" cy="222" rx="9" ry="11"/>
  <path d="M66 200 L134 200 L136 296 L104 296 L100 232 L96 296 L64 296 Z"/>
  <rect x="64" y="290" width="32" height="96" rx="15"/>
  <rect x="104" y="290" width="32" height="96" rx="15"/>
  <ellipse cx="78" cy="398" rx="17" ry="9"/>
  <ellipse cx="122" cy="398" rx="17" ry="9"/>`;

// Tappable shapes per region.
const SHAPES = {
  front: {
    shoulders: ['<ellipse cx="58" cy="92" rx="17" ry="16"/>', '<ellipse cx="142" cy="92" rx="17" ry="16"/>'],
    chest: ['<path d="M76 82 Q100 74 124 82 C128 96 128 108 122 118 Q100 126 78 118 C72 108 72 96 76 82 Z"/>'],
    arms: ['<rect x="34" y="110" width="26" height="102" rx="13"/>', '<rect x="140" y="110" width="26" height="102" rx="13"/>'],
    core: ['<rect x="76" y="126" width="48" height="66" rx="16"/>'],
    quads: ['<path d="M64 206 C62 238 64 268 70 292 L94 292 C95 266 92 236 90 206 Z"/>', '<path d="M136 206 C138 238 136 268 130 292 L106 292 C105 266 108 236 110 206 Z"/>'],
    'inner-thighs': ['<rect class="hit" x="84" y="200" width="32" height="72"/>', '<path d="M90 204 L110 204 C109 230 105 252 100 268 C95 252 91 230 90 204 Z"/>'],
  },
  back: {
    'upper-back': ['<path d="M62 82 Q100 66 138 82 C136 108 130 128 118 142 L82 142 C70 128 64 108 62 82 Z"/>'],
    'lower-back': ['<rect x="78" y="145" width="44" height="36" rx="14"/>'],
    glutes: ['<path d="M100 186 Q100 182 96 182 Q68 180 66 204 Q64 230 96 230 Q100 230 100 222 Z"/>', '<path d="M100 186 Q100 182 104 182 Q132 180 134 204 Q136 230 104 230 Q100 230 100 222 Z"/>'],
    hamstrings: ['<rect x="64" y="234" width="32" height="58" rx="14"/>', '<rect x="104" y="234" width="32" height="58" rx="14"/>'],
    calves: ['<ellipse cx="80" cy="330" rx="17" ry="34"/>', '<ellipse cx="120" cy="330" rx="17" ry="34"/>'],
  },
};

// Name labels beside the figure, each with a thin line to its shape.
// side L/R = which margin; y = label height; to = where the line meets the shape.
const LABELS = {
  front: {
    shoulders: { s: 'L', y: 84, to: [44, 90] },
    chest: { s: 'R', y: 100, to: [120, 100] },
    arms: { s: 'L', y: 160, to: [37, 160] },
    core: { s: 'R', y: 158, to: [120, 158] },
    quads: { s: 'L', y: 250, to: [67, 250] },
    'inner-thighs': { s: 'R', y: 222, to: [106, 222] },
  },
  back: {
    'upper-back': { s: 'L', y: 104, to: [70, 104] },
    'lower-back': { s: 'R', y: 163, to: [122, 163] },
    glutes: { s: 'L', y: 206, to: [70, 206] },
    hamstrings: { s: 'R', y: 262, to: [132, 262] },
    calves: { s: 'L', y: 330, to: [66, 330] },
  },
};
const LEFT_X = -8; const RIGHT_X = 208;

function labelSvg(id, name) {
  const l = LABELS[side][id];
  if (!l) return '';
  const left = l.s === 'L';
  const x = left ? LEFT_X : RIGHT_X;
  const lineFrom = left ? x + 4 : x - 4;
  return `<line class="region__lead" x1="${lineFrom}" y1="${l.y - 4}" x2="${l.to[0]}" y2="${l.to[1]}"/>`
    + `<circle class="region__dot" cx="${l.to[0]}" cy="${l.to[1]}" r="2.2"/>`
    + `<text class="region__name" x="${x}" y="${l.y}" text-anchor="${left ? 'end' : 'start'}">${esc(name)}</text>`;
}

let side = 'front';

export function renderBodyMap(root, go) {
  const regions = data.cards.regions;
  const sel = new Set(state.selected);
  const shapes = SHAPES[side];
  const regionSvg = Object.entries(shapes).map(([id, list]) => {
    const r = regions.find((x) => x.id === id);
    const name = r.label.replace(' 🍑', '');
    return `<g class="region ${sel.has(id) ? 'is-picked' : ''}" data-region="${id}" role="button" tabindex="0" aria-label="${esc(name)}">${list.join('')}${labelSvg(id, name)}</g>`;
  }).join('');

  const list = regions.map((r) => `
    <li class="region-row ${sel.has(r.id) ? 'is-picked' : ''}">
      <button class="region-row__pick" data-pick="${r.id}" aria-pressed="${sel.has(r.id)}" aria-label="${esc(t('map.add', { name: r.label.replace(' 🍑', '') }))}">${sel.has(r.id) ? '✓' : '+'}</button>
      <a class="region-row__go" href="#/muscle/${r.id}">${esc(r.label)} <span class="muted small">${t(`map.side.${r.side}`)}</span><span aria-hidden="true">›</span></a>
    </li>`).join('');

  root.innerHTML = `
    <header class="topbar"><div><h1>${t('map.title')}</h1><p class="muted">${t('map.sub')}</p></div></header>
    <div class="seg" role="tablist" aria-label="${t('map.title')}">
      <button role="tab" aria-selected="${side === 'front'}" data-side="front">${t('map.front')}</button>
      <button role="tab" aria-selected="${side === 'back'}" data-side="back">${t('map.back')}</button>
    </div>
    <figure class="body">
      <svg viewBox="-92 0 384 420" aria-label="${side === 'front' ? t('map.frontOf') : t('map.backOf')}">
        <g class="skin">${BASE}</g>
        ${side === 'back' ? '<path class="spine" d="M100 72 L100 182" />' : ''}
        ${regionSvg}
      </svg>
    </figure>
    ${sel.size ? `<div class="build-bar"><span>${t('map.picked', { n: sel.size })}</span><button class="btn btn--primary" data-act="build">${t('map.build')}</button></div>` : ''}
    <section class="card">
      <h3>${t('map.all')}</h3>
      <p class="muted small">${t('map.allSub')}</p>
      <ul class="region-list">${list}</ul>
    </section>`;

  root.querySelectorAll('[data-side]').forEach((b) => b.addEventListener('click', () => { side = b.dataset.side; renderBodyMap(root, go); }));
  root.querySelectorAll('[data-region]').forEach((g) => {
    const open = () => {
      g.classList.add('is-tapped');
      setTimeout(() => go(`muscle/${g.dataset.region}`), 220);
    };
    g.addEventListener('click', open);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
  root.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
    togglePick(b.dataset.pick);
    renderBodyMap(root, go);
  }));
  root.querySelector('[data-act="build"]')?.addEventListener('click', () => go('build'));
}

export function togglePick(id) {
  const i = state.selected.indexOf(id);
  if (i >= 0) state.selected.splice(i, 1); else state.selected.push(id);
  save();
}
export function setSide(s) { side = s; }
