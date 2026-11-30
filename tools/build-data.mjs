#!/usr/bin/env node
// One-off data builder for Peach Ass. Run on your Mac: `node tools/build-data.mjs`
// Downloads free-exercise-db (Unlicense, public domain), keeps only the exercises
// and stretches named in data/cards.json, copies their photos into data/images/,
// and writes data/exercises.json. Commit the output; the app never fetches GitHub.
// ✍️ Claude · 2026-12-01

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DB = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main';
const force = process.argv.includes('--force');

const cards = JSON.parse(await readFile(join(ROOT, 'data/cards.json'), 'utf8'));
const wanted = new Set([
  ...Object.keys(cards.exercises),
  ...Object.values(cards.stretches).map((s) => s.dbId).filter(Boolean),
]);

console.log(`Downloading exercises.json …`);
const res = await fetch(`${DB}/dist/exercises.json`);
if (!res.ok) throw new Error(`exercises.json: HTTP ${res.status}`);
const all = await res.json();
const byId = new Map(all.map((e) => [e.id, e]));

const missing = [...wanted].filter((id) => !byId.has(id));
if (missing.length) {
  console.error('These ids from cards.json are not in the database:', missing);
  process.exit(1);
}

const out = [];
for (const id of [...wanted].sort()) {
  const e = byId.get(id);
  const images = [];
  for (const rel of e.images.slice(0, 2)) {
    const dest = join(ROOT, 'data/images', rel);
    images.push(`data/images/${rel}`);
    if (existsSync(dest) && !force) continue;
    await mkdir(dirname(dest), { recursive: true });
    const r = await fetch(`${DB}/exercises/${rel}`);
    if (!r.ok) throw new Error(`${rel}: HTTP ${r.status}`);
    await writeFile(dest, Buffer.from(await r.arrayBuffer()));
    console.log('  image', rel);
  }
  out.push({
    id: e.id,
    name: e.name,
    level: e.level,
    equipment: e.equipment,
    category: e.category,
    primaryMuscles: e.primaryMuscles,
    secondaryMuscles: e.secondaryMuscles,
    instructions: e.instructions,
    images,
  });
}

await writeFile(join(ROOT, 'data/exercises.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`Wrote data/exercises.json with ${out.length} entries.`);
