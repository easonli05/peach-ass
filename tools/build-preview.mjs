#!/usr/bin/env node
// Builds a preview copy of the app in .preview/ for viewing as a Claude artifact.
// Not part of the real app: it strips the page shell (the artifact host adds its own),
// turns on preview mode (no service worker, routes kept in memory, sample-data button).
// ✍️ Claude · 2026-12-01
import { readFile, writeFile, rm, cp, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '.preview');
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const d of ['css', 'js', 'data', 'icons']) await cp(join(ROOT, d), join(OUT, d), { recursive: true });

let html = await readFile(join(ROOT, 'index.html'), 'utf8');
const head = html.match(/<!--HEAD-START-->([\s\S]*?)<!--HEAD-END-->/)[1]
  .split('\n').filter((l) => /<title>/.test(l)).join('\n');
const css = html.match(/<link rel="stylesheet"[^>]*>/)[0];
const body = html.match(/<body>([\s\S]*?)<\/body>/)[1]
  .replace('<script type="module"', '<script>window.PEACH_PREVIEW = true;</script>\n<script type="module"');
await writeFile(join(OUT, 'index.html'),
  `${head}\n<meta name="claude:viewport-fit-sides" content="cover">\n${css}\n${body.trim()}\n`);

const files = {};
const { readdir } = await import('node:fs/promises');
async function walk(dir, rel = '') {
  for (const e of await readdir(join(OUT, dir, rel), { withFileTypes: true })) {
    const r = join(rel, e.name);
    if (e.isDirectory()) await walk(dir, r); else files[join(dir, r)] = join('.preview', dir, r);
  }
}
for (const d of ['css', 'js', 'data', 'icons']) await walk(d);
await writeFile(join(OUT, 'files.json'), JSON.stringify(files, null, 1));
console.log(`.preview/ ready: index.html + ${Object.keys(files).length} files`);
