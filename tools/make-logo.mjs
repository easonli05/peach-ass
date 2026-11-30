// Cuts tools/logo-source.webp into icons/logo*.png and the app icons (Google Chrome + playwright-core).  ✍️ Claude · 2026-12-01
// Usage from the repo root: npx -y -p playwright-core@1.48.2 node tools/make-logo.mjs .
import { chromium } from 'playwright-core';
import { readFile, writeFile } from 'node:fs/promises';
const ROOT = process.argv[2] || '.';
const src = 'data:image/webp;base64,' + (await readFile(`${ROOT}/tools/logo-source.webp`)).toString('base64');
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const p = await b.newPage();
const out = await p.evaluate(async (src) => {
  const img = new Image(); img.src = src; await img.decode();
  const W = img.width, H = img.height;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, W, H); const px = d.data;
  // the source is already transparent; keep its alpha as is
  g.putImageData(d, 0, 0);
  const bbox = (x0, x1) => { let l = W, r = 0, t = H, bt = 0;
    for (let y = 0; y < H; y++) for (let x = x0; x < x1; x++) if (px[(y * W + x) * 4 + 3] > 20) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); bt = Math.max(bt, y); }
    return { l, r, t, b: bt }; };
  // the mark is everything left of the first fully empty column gap after x=300
  let split = 300; for (; split < W; split++) { let empty = true; for (let y = 0; y < H; y++) if (px[(y * W + split) * 4 + 3] > 20) { empty = false; break; } if (empty) break; }
  const mark = bbox(0, split), all = bbox(0, W);
  const crop = (bx, scale, recolorFrom = null) => {
    const w = bx.r - bx.l + 1, h = bx.b - bx.t + 1;
    const cc = document.createElement('canvas'); cc.width = Math.round(w * scale); cc.height = Math.round(h * scale);
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
    const tg = tmp.getContext('2d'); tg.putImageData(g.getImageData(bx.l, bx.t, w, h), 0, 0);
    if (recolorFrom != null) { const id = tg.getImageData(0, 0, w, h); for (let y = 0; y < h; y++) for (let x = recolorFrom - bx.l; x < w; x++) { const i = (y * w + x) * 4; if (id.data[i + 3]) { id.data[i] = 255; id.data[i + 1] = 233; id.data[i + 2] = 221; } } tg.putImageData(id, 0, 0); }
    const cg = cc.getContext('2d'); cg.imageSmoothingQuality = 'high'; cg.drawImage(tmp, 0, 0, cc.width, cc.height);
    return cc.toDataURL('image/png');
  };
  const markURL = crop(mark, 1);
  const icon = (size) => { const cc = document.createElement('canvas'); cc.width = cc.height = size; const cg = cc.getContext('2d');
    cg.fillStyle = '#FFF1E8'; cg.fillRect(0, 0, size, size);
    const w = mark.r - mark.l + 1, h = mark.b - mark.t + 1, s = (size * 0.74) / Math.max(w, h);
    cg.imageSmoothingQuality = 'high';
    cg.drawImage(c, mark.l, mark.t, w, h, (size - w * s) / 2, (size - h * s) / 2 + size * 0.01, w * s, h * s);
    return cc.toDataURL('image/png'); };
  return { split, mark, all, markURL, logo: crop(all, 0.6), logoDark: crop(all, 0.6, split), i180: icon(180), i192: icon(192), i512: icon(512) };
}, src);
const save = (f, u) => writeFile(`${ROOT}/icons/${f}`, Buffer.from(u.split(',')[1], 'base64'));
await save('logo-mark.png', out.markURL); await save('logo.png', out.logo); await save('logo-dark.png', out.logoDark);
await save('apple-touch-icon.png', out.i180); await save('icon-192.png', out.i192); await save('icon-512.png', out.i512);
console.log('split', out.split, 'mark', out.mark, 'all', out.all);
await b.close();
