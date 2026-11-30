// Peach Ass · shared UI helpers.  ✍️ Claude · 2026-12-01

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// The data the app ships with (filled by app.js at start).
export const data = { db: new Map(), cards: null };

export function exName(id) {
  return data.cards.exercises[id]?.name || data.cards.stretches[id]?.name || data.db.get(id)?.name || id;
}

export function regionOf(exId) {
  return data.cards.regions.find((r) => r.exercises.includes(exId));
}

// Start/end photo demo. Cross-fades every 1.2 s; a pause button stops it.
// Designed as one box so a <video> can replace the photos later.
export function demoHTML(images, alt, art = '🍑') {
  if (!images || images.length === 0) {
    return `<div class="demo demo--art" role="img" aria-label="${esc(alt)}"><span>${art}</span></div>`;
  }
  const [a, b] = images;
  if (!b) return `<div class="demo"><img src="${esc(a)}" alt="${esc(alt)}" decoding="async"></div>`;
  return `
    <div class="demo" data-demo>
      <img class="demo__img demo__img--a" src="${esc(a)}" alt="${esc(alt)}: start position" decoding="async">
      <img class="demo__img demo__img--b" src="${esc(b)}" alt="${esc(alt)}: end position" decoding="async">
      <span class="demo__tag" aria-hidden="true">Start</span>
      <button class="demo__pause" type="button" aria-label="Pause the demo" data-demo-pause>❚❚</button>
    </div>`;
}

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
      if (tag) tag.textContent = end ? 'End' : 'Start';
    };
    demoTimers.push(setInterval(tick, 1200));
    btn?.addEventListener('click', () => {
      paused = !paused;
      btn.textContent = paused ? '▶' : '❚❚';
      btn.setAttribute('aria-label', paused ? 'Play the demo' : 'Pause the demo');
    });
  });
}

export function stepsHTML(card, title) {
  const n = card.steps.length;
  return `
    <section class="card steps">
      <h3>${esc(title)} <span class="muted">· ${n} steps</span></h3>
      <ol>${card.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <p class="feel feel--yes"><b>✓ You should feel it in:</b> ${esc(card.feel)}</p>
      <p class="feel feel--no"><b>✗ Not in:</b> ${esc(card.notIn)}</p>
    </section>`;
}

export function moreDetailHTML(dbEntry) {
  if (!dbEntry?.instructions?.length) return '';
  return `
    <details class="more">
      <summary>More detail</summary>
      <ol>${dbEntry.instructions.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <p class="muted small">From free-exercise-db.</p>
    </details>`;
}

let toastTimer;
export function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('toast--show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('toast--show'), 2600);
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

let wakeLock = null;
export async function keepAwake(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener?.('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (_) { wakeLock = null; }
}
