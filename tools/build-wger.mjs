// node tools/build-wger.mjs [--offline]
// One-off build: adds wger.de (the free, open-source exercise database) as an extra tutorial source.
// Reads the public API (no account), caches every response in tools/.wger-cache/ (re-runs don't hit wger again),
// waits about a second between requests, and writes:
//   tools/wger-matches.json   our exercises → best wger match, with confidence and reasons, plus anything to check
//   data/wger.json            what the app uses: descriptions (zh-Hant if wger has it, en) and images with credits
//   data/wger/images/         only images whose licence allows reuse (CC-BY-SA 3/4, CC-BY 4, CC0) and has an author
// The app never calls wger at runtime.  ✍️ Claude · 2026-12-01
// edited by ✍️ Claude · 2026-12-05 — Eason's wger picks for the 2 chest exercises (Queue #73)
import { mkdirSync, existsSync, readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, 'tools', '.wger-cache');
const API = 'https://wger.de/api/v2';
const UA = 'peach-ass-build/1.0 (personal non-commercial workout app; one-off build, cached)';
const OFFLINE = process.argv.includes('--offline');
mkdirSync(CACHE, { recursive: true });

// Licences that allow reuse in our app, by wger licence id (see /api/v2/license/). 5 = ODbL (a database licence,
// not meant for pictures) and anything unknown are skipped.
const REUSABLE = {
  1: { name: 'CC BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/' },
  2: { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
  3: { name: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  4: { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
};
const LANG = { en: 2, zh: 24 };
// Eason's final choices (Marcus chat, 2026-12-01): these wger exercises are used whatever the scoring says.
const CHOSEN = {
  'Triceps_Pushdown_-_Rope_Attachment': 1900, 'One-Legged_Cable_Kickback': 1131,
  Seated_Leg_Curl: 366, Lying_Leg_Curls: 365,
  Leverage_Chest_Press: 129, Dead_Bug: 178, Plank: 458, Leg_Press: 371, Leg_Extensions: 369, Thigh_Adductor: 12,
  'Wide-Grip_Lat_Pulldown': 723, Seated_Cable_Rows: 1117, Hyperextensions_Back_Extensions: 301, Butt_Lift_Bridge: 265,
  Thigh_Abductor: 1748, Leverage_Shoulder_Press: 543, Reverse_Machine_Flyes: 139, Butterfly: 135, Machine_Bicep_Curl: 1424, Seated_Calf_Raise: 590,
  // The 8 hip, back and leg exercises added 2026-12-02 (Queue #69): Eason's table in the Marcus chat.
  Single_Leg_Glute_Bridge: 1740, Monster_Walk: 2665, Pull_Through: 1751, 'Step-up_with_Knee_Raise': 981, Hack_Squat: 1414,
  'Straight-Arm_Pulldown': 1726, Leverage_Iso_Row: 1725,
  // The 2 chest exercises added 2026-12-05 (Queue #73): Eason's pick in the helper chat.
  'Incline_Push-Up': 1111,
};
// No wger match at all, by Eason's table (2026-12-02): nothing from wger is used for these.
const NO_MATCH = { Ball_Leg_Curl: 'Eason\'s table: no suitable wger entry', Leverage_Incline_Chest_Press: 'Eason 2026-12-05: no generic wger entry (closest #1773 names one brand)' };
// Eason's final table also fixes the pictures: only these wger image ids may be used, per exercise (none = no picture).
// A picture wger adds later can't slip in.
const PICTURES = {
  Plank: [346], Hyperextensions_Back_Extensions: [11, 12], 'One-Legged_Cable_Kickback': [397],
  Leverage_Shoulder_Press: [195, 196], Butterfly: [111, 112],
  'Straight-Arm_Pulldown': [599], Leverage_Iso_Row: [598],   // barry, CC BY-SA 4.0 (Eason's table, 2026-12-02)
};
// Checked by eye (2026-12-01): a licence label on wger isn't enough when the picture itself says otherwise. Skipped:
const UNCLEAR_IMAGES = {
  415: 'shows "© February 2008 HOIST® Fitness Systems" (a copyright notice, not CC)',
  370: 'carries a WeightTraining.guide watermark (a commercial site): the CC label is doubtful',
  374: 'carries a WeightTraining.guide watermark (a commercial site): the CC label is doubtful',
  593: 'same commercial 3D style as the watermarked WeightTraining.guide pictures: provenance unclear',
  386: 'same commercial 3D style as the watermarked WeightTraining.guide pictures (and the same uploader): provenance unclear',
  399: 'uploaded by the same person as the watermarked pictures: provenance unclear',
  351: 'looks the same as image 346 (a near-identical copy)',
  352: 'doesn\'t show a plank (a seated leg-raise move filed under this exercise)',
  353: 'not checked as a plank picture; the plank already has one clear picture',
  649: 'an AI-looking infographic with stray "[cite: 6]" text; Eason\'s final table has no triceps picture',
  179: 'Eason\'s final table has no leg curl pictures', 180: 'Eason\'s final table has no leg curl pictures',
  181: 'Eason\'s final table has no leg curl pictures', 182: 'Eason\'s final table has no leg curl pictures',
};
// Kept at Eason's explicit choice (final table, 2026-12-01) although the uploader's other pictures carried a
// commercial watermark: 397 (cable glute extension, Franpol, no watermark on this one).
// Also kept at Eason's explicit choice ("use", Marcus chat 2026-12-02), accepting the risk he was shown: 598 and 599
// (machine row, straight-arm pulldown, "barry", CC BY-SA 4.0) look like commercial 3D renders with a faint
// logo-like square behind the figure.
// Descriptions left out after reading them (2026-12-01): they'd confuse rather than help next to our step cards.
const SKIP_DESCRIPTION = {
  Thigh_Abductor: 'contradicts itself (inner thighs on the pads, then push outward) and claims it reduces knee injuries',
  Thigh_Adductor: 'unclear set-up wording and the text ends mid-word',
  Dead_Bug: 'nearly the whole text also appears in a 2021 article (valuehubservices.com) with no CC grant: provenance unclear',
  Hack_Squat: 'Eason\'s table: no text (wger\'s text also describes a barbell hack squat, which isn\'t in her plan)',
  Monster_Walk: 'wger\'s text teaches walking forward; our card (Eason\'s 彈力帶側走) walks sideways (Codex review, 2026-12-02)',
  'Step-up_with_Knee_Raise': 'wger\'s text is a plain step-up onto a chair, with no knee raise and no named author (Codex review, 2026-12-02)',
};
// Credits wger has wrong, corrected from the original source (checked 2026-12-01 on Wikimedia Commons).
const CREDIT_FIX = {
  195: { author: 'Everkinetic', authorUrl: 'http://everkinetic.com/', source: 'https://commons.wikimedia.org/wiki/File:Shoulder-press-machine-1.png' },
  196: { author: 'Everkinetic', authorUrl: 'http://everkinetic.com/', source: 'https://commons.wikimedia.org/wiki/File:Shoulder-press-machine-2.png' },
};
// What we changed, recorded with each item (CC licences ask for it).
const IMAGE_CHANGE = 'resized to at most 800 px';
const TEXT_CHANGE = 'converted from HTML to plain text';
const https = (u) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : null);

// ---------- polite, cached fetching ----------
let last = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function cached(url, kind = 'json') {
  const file = join(CACHE, createHash('sha1').update(url).digest('hex') + (kind === 'json' ? '.json' : '.bin'));
  if (existsSync(file)) return kind === 'json' ? JSON.parse(readFileSync(file, 'utf8')) : readFileSync(file);
  if (OFFLINE) throw new Error(`not cached (offline): ${url}`);
  const wait = 1100 - (Date.now() - last); if (wait > 0) await sleep(wait);
  last = Date.now();
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: kind === 'json' ? 'application/json' : '*/*' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const body = kind === 'json' ? await res.json() : Buffer.from(await res.arrayBuffer());
  writeFileSync(file, kind === 'json' ? JSON.stringify(body) : body);
  return body;
}
async function all(path) {
  const out = []; let url = `${API}/${path}`;
  while (url) { const page = await cached(url); out.push(...page.results); url = page.next; }
  return out;
}

// ---------- text ----------
const plain = (html) => String(html || '')
  .replace(/<\s*(br|\/p|\/li|\/h\d|\/div)\s*\/?>/gi, '\n').replace(/<li[^>]*>/gi, '• ')
  .replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/^•\s*$/gm, '').replace(/\n{2,}/g, '\n').trim();
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
// Traditional vs Simplified: characters that differ between the two scripts.

function script(text) {
  let t = 0; let s = 0;
  for (const ch of text) { if ('這們來對時會說動練習與將點過還麼開關請機臂肩頸頭擊後際實現發轉當壓讓應從邊'.includes(ch)) t++; if ('这们来对时会说动练习与将点过还么开关请机臂肩颈头击后际实现发转当压让应从边'.includes(ch)) s++; }
  return t > s ? 'zh-Hant' : s > t ? 'zh-Hans' : 'zh-unknown';
}

// ---------- matching ----------
// For each of our exercises: search names (English) to look for, the wger equipment it should use, and its muscles
// in wger's terms. Name match counts most; equipment and muscles confirm or lower confidence.
const OURS = {
  Leverage_Chest_Press: { names: ['chest press machine', 'machine chest press', 'chest press', 'seated chest press'], equipment: ['none', 'bench'], muscles: ['pectoralis major'] },
  'Triceps_Pushdown_-_Rope_Attachment': { names: ['triceps pushdown rope', 'tricep rope pushdown', 'triceps pushdown', 'cable pushdown', 'triceps extension cable'], muscles: ['triceps brachii'] },
  Dead_Bug: { names: ['dead bug', 'deadbug'], muscles: ['rectus abdominis'] },
  Plank: { names: ['plank', 'front plank', 'forearm plank'], muscles: ['rectus abdominis', 'obliquus externus abdominis'], maxImages: 1 },   // wger's other plank files are copies or other moves
  Leg_Press: { names: ['leg press', 'leg press machine', 'seated leg press'], muscles: ['quadriceps femoris', 'gluteus maximus'] },
  Leg_Extensions: { names: ['leg extension', 'leg extensions', 'seated leg extension'], muscles: ['quadriceps femoris'] },
  Thigh_Adductor: { names: ['seated hip adduction', 'hip adduction machine', 'adductor machine', 'hip adductor', 'adduction machine'], muscles: [], avoid: ['band', 'cable', 'lying', 'standing'] },
  'Wide-Grip_Lat_Pulldown': { names: ['wide grip pulldown', 'wide grip lat pulldown', 'lat pulldown', 'lat pull down'], muscles: ['latissimus dorsi'], avoid: ['close', 'underhand', 'supinated', 'reverse', 'straight arm', 'single', 'one arm', 'band', 'kneeling', 'inverted', 'isometric', 'plate', 'neutral', 'v bar', 'cross body'] },
  Seated_Cable_Rows: { names: ['seated cable row', 'seated cable rows', 'cable row', 'seated row'], muscles: ['latissimus dorsi', 'trapezius'] },
  Hyperextensions_Back_Extensions: { names: ['hyperextensions', 'back extension', 'hyperextension', 'back extensions', 'lower back extensions'], muscles: [], avoid: ['reverse', 'ball', 'floor', 'prone', 'machine'] },
  'One-Legged_Cable_Kickback': { names: ['cable glute kickback', 'glute kickback cable', 'cable kickback', 'glute kickback'], muscles: ['gluteus maximus'], avoid: ['band', 'rubber', 'elastic', 'prone', 'quadruped', 'donkey', 'triceps', 'tricep', 'dumbbell'] },
  Butt_Lift_Bridge: { names: ['glute bridge', 'bridge', 'hip bridge', 'glute bridges'], muscles: ['gluteus maximus'] },
  Thigh_Abductor: { names: ['machine hip abduction', 'hip abduction machine', 'abductor machine', 'hip abductor', 'abduction machine'], muscles: [], avoid: ['band', 'cable', 'lying', 'standing', 'quadruped', 'side lying'] },
  Seated_Leg_Curl: { names: ['seated leg curl', 'leg curl seated', 'leg curl'], muscles: ['biceps femoris'], avoid: ['lying', 'standing', 'single', 'elastic', 'band', 'ball', 'nordic', 'slider'] },
  Leverage_Shoulder_Press: { names: ['shoulder press machine', 'machine shoulder press', 'shoulder press'], muscles: ['anterior deltoid', 'deltoid'] },
  Reverse_Machine_Flyes: { names: ['reverse fly machine', 'reverse pec deck', 'reverse butterfly', 'rear delt fly machine', 'reverse flyes machine'], muscles: [], avoid: ['standing', 'cable', 'dumbbell', 'incline', 'bent over', 'band', 'lying'] },
  Butterfly: { names: ['butterfly', 'pec deck', 'chest fly machine', 'machine fly', 'butterfly machine'], muscles: ['pectoralis major'] },
  Machine_Bicep_Curl: { names: ['machine bicep curl', 'biceps curl machine', 'bicep curl machine', 'preacher curl machine'], muscles: ['biceps brachii'] },
  Lying_Leg_Curls: { names: ['lying leg curl', 'leg curl lying', 'lying leg curls', 'leg curl'], muscles: ['biceps femoris'], avoid: ['seated', 'standing', 'single', 'elastic', 'band', 'ball', 'nordic', 'slider'] },
  Seated_Calf_Raise: { names: ['seated calf raise', 'sitting calf raises', 'seated calf raises', 'calf raise seated'], muscles: ['gastrocnemius', 'soleus'], avoid: ['standing', 'single', 'donkey', 'leg press', 'smith'] },
  // Added 2026-12-02 (#69); all but the ball leg curl are fixed by CHOSEN, these hints only fill the report.
  Single_Leg_Glute_Bridge: { names: ['single leg glute bridge', 'single leg bridge'], muscles: ['gluteus maximus'] },
  Monster_Walk: { names: ['monster walk', 'banded monster walk', 'band side walk'], muscles: [] },
  Pull_Through: { names: ['cable pull through', 'pull through'], muscles: ['gluteus maximus'] },
  'Step-up_with_Knee_Raise': { names: ['step up', 'step ups', 'step up knee raise'], muscles: [] },
  Hack_Squat: { names: ['hack squat', 'hack squats', 'machine hack squat'], muscles: ['quadriceps femoris'] },
  Ball_Leg_Curl: { names: ['swiss ball leg curl', 'stability ball leg curl'], muscles: ['biceps femoris'] },
  'Straight-Arm_Pulldown': { names: ['straight arm pulldown', 'straight arm pulldown cable'], muscles: ['latissimus dorsi'] },
  Leverage_Iso_Row: { names: ['seated row machine', 'machine row', 'seated row'], muscles: ['latissimus dorsi'] },
  // Added 2026-12-05 (#73): fixed by CHOSEN / NO_MATCH, these hints only fill the report.
  Leverage_Incline_Chest_Press: { names: ['incline chest press machine', 'incline machine press', 'incline chest press', 'machine incline press'], muscles: ['pectoralis major'], avoid: ['decline', 'dumbbell', 'barbell', 'smith', 'cable', 'flat'] },
  'Incline_Push-Up': { names: ['incline push up', 'incline push ups', 'incline pushup', 'push up incline', 'elevated push up'], muscles: ['pectoralis major'], avoid: ['decline', 'feet elevated', 'knee', 'clap', 'diamond'] },
};
const tokens = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 1));
function nameScore(candidate, wanted) {
  const a = norm(candidate); let best = 0;
  for (const w of wanted) {
    const b = norm(w);
    if (a === b) return 1;
    const ta = tokens(a); const tb = tokens(b);
    const inter = [...tb].filter((x) => ta.has(x)).length;
    const s = inter / Math.max(tb.size, 1) * 0.8 + inter / Math.max(ta.size, 1) * 0.2;   // all wanted words present matters most
    best = Math.max(best, s);
  }
  return best;
}

async function main() {
  const cards = JSON.parse(readFileSync(join(ROOT, 'data/cards.json'), 'utf8'));
  const db = new Map(JSON.parse(readFileSync(join(ROOT, 'data/exercises.json'), 'utf8')).map((e) => [e.id, e]));
  const ours = Object.keys(cards.exercises);
  const [equipment, muscles] = [await all('equipment/?limit=100'), await all('muscle/?limit=100')];
  const eqName = new Map(equipment.map((e) => [e.id, e.name]));
  const muName = new Map(muscles.map((m) => [m.id, (m.name_en || m.name || '').toLowerCase()]));
  const muLatin = new Map(muscles.map((m) => [m.id, (m.name || '').toLowerCase()]));
  const infos = await all('exerciseinfo/?limit=100');
  console.log(`wger: ${infos.length} exercises, ${equipment.length} equipment, ${muscles.length} muscles`);

  // Every explicit choice is checked before anything is processed or written: one missing choice stops the whole
  // build with the previous output untouched.
  const missing = Object.entries(CHOSEN).filter(([, wid]) => { const ex = infos.find((x) => x.id === wid); return !ex || !(ex.translations || []).some((t) => t.language === LANG.en); });
  if (missing.length) throw new Error(`Eason's choice(s) missing from wger or without an English name: ${missing.map(([k, w]) => `${k} → #${w}`).join(', ')}. Nothing written.`);
  const matches = {}; const out = {}; const keepFiles = new Set();
  for (const id of ours) {
    if (NO_MATCH[id]) { matches[id] = { ours: cards.exercises[id].name, match: null, confidence: 'none (Eason)', reason: NO_MATCH[id], images: [] }; continue; }
    const want = OURS[id];
    const scored = [];
    for (const ex of infos) {
      const en = (ex.translations || []).filter((t) => t.language === LANG.en);
      if (!en.length) continue;
      const ns = Math.max(...en.map((t) => nameScore(t.name, want.names)));
      if (ns < 0.5) continue;
      const exMuscles = [...ex.muscles, ...(ex.muscles_secondary || [])].map((m) => [muName.get(m.id) || '', muLatin.get(m.id) || '']).flat();
      const musc = want.muscles.length ? want.muscles.some((w) => exMuscles.some((m) => m.includes(w))) : null;
      const eq = ex.equipment.map((e) => eqName.get(e.id) || e.name);
      const freeWeights = eq.some((n) => /barbell|dumbbell|kettlebell|sz-bar|pull-up bar/i.test(n));   // not in her plan
      // Words that mean a different variant (close grip, band, standing…) and user-made "(Custom)" copies count against.
      const enNames = en.map((t) => norm(t.name)).join(' | ');
      const clash = (want.avoid || []).some((w) => enNames.includes(w)) || /\bcustom\b/.test(enNames);
      const score = ns + (musc === true ? 0.15 : musc === false ? -0.2 : 0) + (freeWeights ? -0.4 : 0) + (clash ? -0.5 : 0) + ((ex.images || []).length ? 0.05 : 0);
      scored.push({ ex, en: en[0].name, ns, musc, eq, score });
    }
    scored.sort((a, b) => b.score - a.score);
    let best = scored[0];
    if (CHOSEN[id]) {
      const ex = infos.find((x) => x.id === CHOSEN[id]);
      const en = (ex?.translations || []).find((t) => t.language === LANG.en);
      // An explicit choice that can't be found stops the build before anything is written (never a silent swap).
      if (!ex || !en) throw new Error(`Eason's choice for ${id} (wger #${CHOSEN[id]}) is missing from wger or has no English name: nothing written`);
      best = { ex, en: en.name, ns: 1, musc: null, eq: ex.equipment.map((e) => eqName.get(e.id) || e.name), score: 9, chosen: true };
    }
    const confidence = best?.chosen ? 'chosen by Eason' : !best ? 'unmatched' : best.ns >= 0.99 && best.musc !== false && best.score - (scored[1]?.score ?? 0) > 0.05 ? 'high'
      : best.ns >= 0.75 && best.musc !== false ? 'medium' : 'low';
    matches[id] = {
      ours: cards.exercises[id].name, ourEquipment: db.get(id)?.equipment, ourMuscles: db.get(id)?.primaryMuscles,
      match: best ? { wgerId: best.ex.id, name: best.en, url: `https://wger.de/en/exercise/${best.ex.id}/view`, equipment: best.eq, muscles: best.ex.muscles.map((m) => muName.get(m.id) || m.name), nameScore: +best.ns.toFixed(2), score: +best.score.toFixed(2) } : null,
      confidence,
      alternatives: scored.slice(1, 4).map((s) => ({ wgerId: s.ex.id, name: s.en, equipment: s.eq, score: +s.score.toFixed(2) })),
    };
    if (!best || confidence === 'low' || confidence === 'unmatched') continue;

    // Content from the match: descriptions (zh-Hant if it really is Traditional, en) and reusable images.
    const tr = best.ex.translations || [];
    const enT = tr.find((t) => t.language === LANG.en);
    const zhT = tr.find((t) => t.language === LANG.zh);
    const zhText = zhT ? plain(zhT.description) : '';
    const zhScript = zhText ? script(zhText) : null;
    const entry = { wgerId: best.ex.id, name: enT?.name || best.en, url: `https://wger.de/en/exercise/${best.ex.id}/view`, confidence, description: {}, images: [] };
    const enText = enT ? plain(enT.description) : '';
    const textCredit = (tr0) => ({ license: REUSABLE[tr0.license]?.name || null, licenseUrl: REUSABLE[tr0.license]?.url || null, author: tr0.license_author || null, source: entry.url, changes: TEXT_CHANGE });
    if (SKIP_DESCRIPTION[id]) matches[id].descriptionSkipped = SKIP_DESCRIPTION[id];
    else if (enText.length >= 30) entry.description.en = { text: enText, ...textCredit(enT) };
    if (!SKIP_DESCRIPTION[id] && zhText.length >= 10 && zhScript === 'zh-Hant') entry.description.zh = { text: zhText, ...textCredit(zhT) };
    matches[id].chinese = zhT ? (zhScript === 'zh-Hant' ? 'yes (Traditional)' : `no (wger's Chinese text is ${zhScript})`) : 'no';
    for (const d of Object.values(entry.description)) if (!d.license) delete entry.description[Object.keys(entry.description).find((k) => entry.description[k] === d)];
    matches[id].images = [];
    const seen = new Map();   // identical pictures uploaded twice: keep one
    for (const img of best.ex.images || []) {
      const lic = REUSABLE[img.license];
      const author = (img.license_author || '').trim();
      const reason = !(PICTURES[id] || []).includes(img.id) ? 'not in Eason\'s final picture list' : !lic ? `licence ${img.license} not reusable/unknown` : !author && img.license !== 3 ? 'no author given' : UNCLEAR_IMAGES[img.id] || null;
      if (reason) { matches[id].images.push({ wgerImage: img.id, kept: false, reason }); continue; }
      const ext = (extname(new URL(img.image).pathname) || '.png').toLowerCase();
      let file = `data/wger/images/${best.ex.id}-${img.id}${ext}`;
      const bin = await cached(img.image, 'bin');
      const digest = createHash('sha1').update(bin).digest('hex');
      if (seen.has(digest)) { matches[id].images.push({ wgerImage: img.id, kept: false, reason: `the same picture as image ${seen.get(digest)}` }); continue; }
      seen.set(digest, img.id);
      mkdirSync(join(ROOT, 'data/wger/images'), { recursive: true });
      writeFileSync(join(ROOT, file), bin);
      // Keep files small for phones: at most 800 px on the long side (macOS sips; skipped if unavailable).
      const dims = () => { try { const o = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', join(ROOT, file)]).toString(); return [...o.matchAll(/pixel(?:Width|Height): (\d+)/g)].map((m) => Number(m[1])); } catch (_) { return []; } };
      const before = dims();
      try { execFileSync('sips', ['-Z', '800', join(ROOT, file)], { stdio: 'ignore' }); } catch (_) { /* keep as is */ }
      const after = dims();
      const resized = before.length === 2 && after.length === 2 && (before[0] !== after[0] || before[1] !== after[1]);
      // The file name carries a hash of its bytes, so a changed picture gets a new name (phones never keep an old one).
      const bytes = readFileSync(join(ROOT, file));
      const named = file.replace(/(\.[a-z0-9]+)$/, `-${createHash('sha1').update(bytes).digest('hex').slice(0, 8)}$1`);
      writeFileSync(join(ROOT, named), bytes); unlinkSync(join(ROOT, file)); file = named;
      keepFiles.add(file.split('/').pop());
      const fix = CREDIT_FIX[img.id] || {};
      const credit = { file, license: lic.name, licenseUrl: lic.url, author: fix.author || author || null, authorUrl: https(fix.authorUrl) || https(img.license_author_url) || null,
        source: https(fix.source) || https(img.license_object_url) || entry.url, wgerPage: entry.url, original: img.image, ...(resized ? { changes: `${IMAGE_CHANGE} (from ${before[0]}×${before[1]} to ${after[0]}×${after[1]})` } : {}), isMain: !!img.is_main };
      entry.images.push(credit);
      matches[id].images.push({ wgerImage: img.id, kept: true, file, license: lic.name, author: credit.author || '(CC0, no author needed)', ...(CREDIT_FIX[img.id] ? { creditCorrected: `wger says "${author}"; corrected from ${credit.source}` } : {}) });
    }
    entry.images.sort((a, b) => Number(b.isMain) - Number(a.isMain));
    // At most 2 pictures per exercise (the main one first); the rest aren't downloaded or kept.
    for (const extra of entry.images.splice(want.maxImages ?? 2)) { keepFiles.delete(extra.file.split('/').pop()); const m = matches[id].images.find((i) => i.file === extra.file); if (m) { m.kept = false; m.reason = `only ${want.maxImages ?? 2} picture(s) kept for this exercise`; delete m.file; } }
    out[id] = entry;
  }
  // Images no longer used are removed so the folder matches wger.json exactly.
  if (existsSync(join(ROOT, 'data/wger/images'))) for (const f of readdirSync(join(ROOT, 'data/wger/images'))) if (!keepFiles.has(f)) unlinkSync(join(ROOT, 'data/wger/images', f));

  const unsure = Object.entries(matches).filter(([, m]) => m.confidence !== 'high').map(([id, m]) => ({ id, ours: m.ours, confidence: m.confidence, match: m.match?.name || null }));
  writeFileSync(join(ROOT, 'tools/wger-matches.json'), JSON.stringify({ _note: 'Our exercises → best wger match. Check every non-"high" match by hand (and the high ones if you like) before data/wger.json goes live. Low or unmatched ones are left out of data/wger.json.', generatedAt: new Date().toISOString(), toCheck: unsure, matches }, null, 1) + '\n');
  writeFileSync(join(ROOT, 'data/wger.json'), JSON.stringify({ _note: 'Extra tutorial content from wger.de (free, open-source exercise database). Each description and image keeps its own licence and author. Built by tools/build-wger.mjs; the app never calls wger at runtime.', source: 'https://wger.de', exercises: out }, null, 1) + '\n');
  const imgs = Object.values(out).reduce((n, e) => n + e.images.length, 0);
  console.log(`matched ${Object.keys(out).length}/${ours.length} (${unsure.length} to check), ${imgs} images kept`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
