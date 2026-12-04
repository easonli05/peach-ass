// Peach Ass · shared UI helpers.  ✍️ Claude · 2026-12-01

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

import { t, getLang } from './i18n.js';

// The data the app ships with (filled by app.js at start). `cards` is the English
// content with the Chinese overlay applied when the app is in Chinese.
export const data = { db: new Map(), cards: null, base: null, zh: null, videos: null, cheers: null };

// ---------- Ariel Yu's demo links (data/videos.json, edited by hand) ----------
// Plain links that open her public Reels in Instagram / Safari. Nothing of hers is downloaded or embedded.
// Her "lower" / "upper" tips map to our regions; shoulders, chest, core and lower back get none.
const REGION_GROUP = { quads: 'lower', 'inner-thighs': 'lower', glutes: 'lower', hamstrings: 'lower', calves: 'lower', arms: 'upper', 'upper-back': 'upper' };
const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/www\.instagram\.com\/[A-Za-z0-9_\-./?=&]*$/.test(u) ? u : null);
const links = (list) => (Array.isArray(list) ? list.filter((v) => v && typeof v.title === 'string' && v.title && safeUrl(v.url)) : []);
export const exerciseVideos = (id) => links(data.videos?.exercises?.[id]);
export const warmupVideos = () => links(data.videos?.warmup);
export const regionTips = (regionId) => (REGION_GROUP[regionId] ? links(data.videos?.regionTips?.[REGION_GROUP[regionId]]) : []);
export function creator() {
  const c = data.videos?.creator;
  if (!c || !safeUrl(c.profile)) return null;
  return { profile: c.profile, handle: typeof c.handle === 'string' && c.handle.trim() ? c.handle : '@arielyu.fit' };
}
const warningHTML = (v) => (v.warning === 'skip23' ? `<p class="warnbox" role="note">${t('vid.skip23')}</p>` : '');

export function videoButtonsHTML(list) {
  if (!list.length) return '';
  return `<section class="vids">${list.map((v) => `${warningHTML(v)}
    <a class="btn btn--soft vid" href="${esc(v.url)}" target="_blank" rel="noopener">${esc(t('vid.demo', { title: v.title }))}</a>`).join('')}
    <p class="vids__note">${t('vid.net')}</p></section>`;
}

export function tipsHTML(list) {
  if (!list.length) return '';
  return `<section class="tips"><h3>${t('vid.tips')} <span class="vids__note">· ${t('vid.net')}</span></h3>
    <ul class="plain-list links tips__list">${list.map((v) => `<li>${warningHTML(v)}<a href="${esc(v.url)}" target="_blank" rel="noopener">▶ ${esc(v.title)}</a></li>`).join('')}</ul></section>`;
}

export function applyLang(lang) {
  const c = JSON.parse(JSON.stringify(data.base));
  const z = data.zh;
  if (lang === 'zh' && z) {
    for (const r of c.regions) if (z.regions?.[r.id]) r.label = z.regions[r.id];
    for (const [id, e] of Object.entries(c.exercises)) {
      Object.assign(e, z.exercises?.[id] || {});
      e.chip = z.chips?.[e.chip] || e.chip;
    }
    for (const [id, st] of Object.entries(c.stretches)) Object.assign(st, z.stretches?.[id] || {});
    c.warmup = c.warmup.map((w) => ({ ...w, ...(z.warmup?.[w.id] || {}) }));
    Object.assign(c.refuel, z.refuel || {});
    for (const [k, p] of Object.entries(c.plans)) if (z.plans?.[k]) p.label = z.plans[k];
  }
  data.cards = c;
}

export function exName(id) {
  return data.cards.exercises[id]?.name || data.cards.stretches[id]?.name || data.db.get(id)?.name || String(id).replace(/_/g, ' ');
}

export function regionOf(exId) {
  return data.cards.regions.find((r) => r.exercises.includes(exId));
}

// Start/end photo demo. Cross-fades every 1.2 s; a pause button stops it.
// Designed as one box so a <video> can replace the photos later.
export function demoHTML(images, alt, art = '🍑') {
  const missing = `<span class="demo__missing">${t('demo.missing')}</span>`;
  if (!images || images.length === 0) {
    return `<div class="demo demo--art" role="img" aria-label="${esc(alt)}"><span>${art}</span></div>`;
  }
  const [a, b] = images;
  if (!b) return `<div class="demo"><img src="${esc(a)}" alt="${esc(alt)}" decoding="async">${missing}</div>`;
  return `
    <div class="demo" data-demo>
      <img class="demo__img demo__img--a" src="${esc(a)}" alt="${esc(alt)}: ${t('demo.startPos')}" decoding="async">
      <img class="demo__img demo__img--b" src="${esc(b)}" alt="${esc(alt)}: ${t('demo.endPos')}" decoding="async">
      <span class="demo__tag" aria-hidden="true">${t('demo.start')}</span>
      <button class="demo__pause" type="button" aria-label="${t('demo.pause')}" data-demo-pause>❚❚</button>
      ${missing}
    </div>`;
}

// A photo that isn't cached while she's offline: show a soft tile instead of a broken image.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  const demo = img.closest('.demo');
  if (demo) { demo.classList.add('demo--missing'); return; }
  // A missing drawn thumbnail falls back to the exercise photo; a missing photo to the logo tile.
  if (img.dataset.fallback) {
    const next = img.dataset.fallback;
    delete img.dataset.fallback;
    img.classList.remove('thumb');
    img.src = next;
    return;
  }
  if (img.closest('.excard') && !img.classList.contains('img--placeholder')) {
    img.classList.add('img--placeholder');
    img.src = 'icons/logo-mark.png';
  }
}, true);

let demoTimers = [];
export function startDemos(root) {
  demoTimers.forEach(clearInterval);
  demoTimers = [];
  root.querySelectorAll('[data-demo]').forEach((el) => {
    if (reducedMotion()) { el.classList.add('demo--side'); return; }
    let paused = false;
    const tag = el.querySelector('.demo__tag');
    const btn = el.querySelector('[data-demo-pause]');
    const tick = () => {
      if (paused || !document.contains(el)) return;
      const end = el.classList.toggle('demo--end');
      if (tag) tag.textContent = end ? t('demo.end') : t('demo.start');
    };
    demoTimers.push(setInterval(tick, 1200));
    btn?.addEventListener('click', () => {
      paused = !paused;
      btn.textContent = paused ? '▶' : '❚❚';
      btn.setAttribute('aria-label', paused ? t('demo.play') : t('demo.pause'));
    });
  });
}

export function stepsHTML(card, title) {
  const n = card.steps.length;
  return `
    <section class="card steps">
      <h3>${esc(title)} <span class="muted">· ${t('steps.count', { n })}</span></h3>
      <ol>${card.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <p class="feel feel--yes"><b>${t('steps.feel')}</b> ${esc(card.feel)}</p>
      <p class="feel feel--no"><b>${t('steps.not')}</b> ${esc(card.notIn)}</p>
    </section>`;
}

// card.dbText === false: the database's text teaches a different set-up than our card (e.g. the band side walk), so
// it isn't shown (Codex review, #69).
export function moreDetailHTML(dbEntry, card = null) {
  if (!dbEntry?.instructions?.length || card?.dbText === false) return '';
  return `
    <details class="more">
      <summary>${t('more.title')}</summary>
      <ol lang="en">${dbEntry.instructions.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <p class="muted small">${t('more.source')}</p>
    </details>`;
}

// ---------- wger.de (extra tutorial source; our step cards stay the main teaching) ----------
// data/wger.json is built once by tools/build-wger.mjs; the app never calls wger. Every picture and text keeps its
// own credit: author · licence · wger.de.
const wgerOf = (id) => (data.wger && Object.prototype.hasOwnProperty.call(data.wger.exercises || {}, id) ? data.wger.exercises[id] : null);
// Links only to https addresses; pictures only from our own data/wger/images/ folder.
const httpsUrl = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : null);
const wgerFile = (f) => (typeof f === 'string' && /^data\/wger\/images\/[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(f) ? f : null);   // never "." or ".."
const link = (u, text) => (httpsUrl(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : esc(text));
// author · licence · wger.de (· resized / converted), as each licence asks.
const wgerCredit = (c, wgerPage) => `<p class="wger-credit">${c.author ? `${link(c.source, c.author)} · ` : ''}${link(c.licenseUrl, c.license)} · ${link(wgerPage, 'wger.de')}${c.changes ? ` · ${esc(t(/text/.test(c.changes) ? 'wger.changedText' : 'wger.changedImg'))}` : ''}</p>`;
// "另一個角度 / Another view": wger's picture(s) under our own start/end demo (never instead of it).
export function wgerViewHTML(id, name) {
  const w = wgerOf(id);
  if (!w || !w.images?.some((img) => wgerFile(img.file))) return '';
  return `<section class="wger-view" aria-label="${esc(t('wger.view'))}">
    <p class="eyebrow">${t('wger.view')}</p>
    ${w.images.filter((img) => wgerFile(img.file)).map((img) => `<figure>
      <img src="${esc(img.file)}" alt="${esc(t('wger.alt', { name }))}" loading="lazy" decoding="async" onerror="this.closest('figure').hidden = true">
      <figcaption>${wgerCredit(img, img.wgerPage || w.url)}</figcaption>
    </figure>`).join('')}
  </section>`;
}
// "wger 說明 / wger description" under 更多細節, collapsed: Traditional Chinese if wger has it, otherwise English.
export function wgerDescHTML(id) {
  const w = wgerOf(id);
  const d = w && (w.description?.zh || w.description?.en);
  if (!d) return '';
  const isEn = !w.description?.zh;
  return `<details class="more wger-desc">
    <summary>${t('wger.desc')}</summary>
    <p class="wger-desc__text" ${isEn ? 'lang="en"' : ''}>${esc(d.text).replace(/\n/g, '<br>')}</p>
    ${isEn && getLang() === 'zh' ? `<p class="muted small">${t('wger.onlyEn')}</p>` : ''}
    <p class="muted small">${t('wger.cardsWin')}</p>
    ${wgerCredit(d, w.url)}
  </details>`;
}

let toastTimer;
// A priority toast (the save-failure warning) stays up for its time: ordinary toasts arriving meanwhile (like "Saved")
// don't replace it (Codex, #71).
let toastPriorityUntil = 0;
export function toast(msg, ms = 2600, { priority = false } = {}) {
  if (!priority && Date.now() < toastPriorityUntil) return;
  if (priority) toastPriorityUntil = Date.now() + ms;
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('toast--show');
  clearTimeout(toastTimer);
  // Hidden again: the text is cleared too, so a screen reader doesn't find an old message in the status region later
  // (Audrey's review, #71). Cleared after the fade-out.
  toastTimer = setTimeout(() => {
    el.classList.remove('toast--show');
    toastTimer = setTimeout(() => { el.textContent = ''; }, 400);
  }, ms);
}

// A soft two-note chime when rest ends. The audio context is unlocked on a tap.
let ctx;
export function unlockAudio() {
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (_) {}
}
export function chime() {
  try {
    if (!ctx) return;
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = f; o.type = 'sine';
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.4);
    });
  } catch (_) {}
  try { navigator.vibrate?.(200); } catch (_) {}
}

// Screen stays on during a workout. The browser drops the lock whenever the phone locks or she switches apps, so it is
// asked for again each time the app comes back to the front while a workout screen still wants it (Audrey's review,
// #71). One request at a time; turning it off while a request is on its way releases that lock as soon as it arrives.
let wakeLock = null; let wantAwake = false; let asking = null; let askAgain = false;
async function requestLock() {
  if (asking) { askAgain = true; return asking; }   // back in front while a request is on its way: try once more after it
  if (wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  asking = (async () => {
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!wantAwake) { lock.release().catch(() => {}); return; }
      wakeLock = lock;
      lock.addEventListener?.('release', () => { if (wakeLock === lock) wakeLock = null; });
    } catch (_) { /* refused (low battery, not allowed): the workout just goes on */ }
  })().finally(() => {
    asking = null;
    if (askAgain) { askAgain = false; if (wantAwake && !wakeLock && document.visibilityState === 'visible') requestLock(); }
  });
  await asking;
}
export async function keepAwake(on) {
  wantAwake = !!on;
  if (on) return requestLock();
  const lock = wakeLock; wakeLock = null;
  try { await lock?.release(); } catch (_) { /* already released */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wantAwake) requestLock(); });
export const awakeState = () => ({ want: wantAwake, held: !!wakeLock });   // for tests
