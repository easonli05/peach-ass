# Peach Ass 🍑

A pocket gym coach for one beginner. Tap a muscle, see which exercises to do and how, step by step. A plain HTML/CSS/JS progressive web app: no framework, no build step, no backend. Works offline after the first visit. All data stays on the phone.

## Run it on your Mac

Any static server works. From the folder that contains `peach-ass/`:

```sh
python3 -m http.server 8000
# open http://localhost:8000/peach-ass/
```

(A service worker needs `http://localhost` or `https`, so opening `index.html` as a file won't work.)

## Rebuild the exercise data (only if you change the list)

The curated exercise list lives in `data/cards.json`. After editing it:

```sh
node tools/build-data.mjs        # downloads free-exercise-db, copies photos to data/images/, writes data/exercises.json
npx -y -p playwright-core@1.48.2 node tools/make-logo.mjs   # only if you change tools/logo-source.webp (uses Google Chrome)
```

Then bump `VERSION` in `sw.js` so phones fetch the new files, and commit everything (including `data/`). The app never talks to GitHub at runtime.

## Publish on GitHub Pages

1. Create the repo `easonli05/peach-ass` and push `main`.
2. On GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)` → Save**.
3. After a minute the app is at **https://easonli05.github.io/peach-ass/**

## Add it to her iPhone

> Open this link in **Safari** → tap **Share** (the square with the arrow) → **Add to Home Screen** → **Add**.
> Then open Peach Ass from the home screen icon. Open it once with internet so it saves everything for the gym.

## Updating later

Change files, bump `VERSION` in `sw.js`, push. The phone picks up the new version the next time she opens the app with signal (it may take one extra open).

## Files

| Path | What it is |
|---|---|
| `index.html`, `css/app.css` | page shell and styles (light + dark) |
| `js/app.js` | router and screens (home, muscle list, exercise, onboarding, settings) |
| `js/bodymap.js` | SVG body map |
| `js/session.js` | guided workout, rest timer, progression |
| `js/progress.js` | calendar, weekly streak, strength chart, badges |
| `js/store.js` | localStorage, units, backup |
| `js/ui.js` | shared helpers (photo demo, step card, toast, chime, language overlay) |
| `js/i18n.js` | all app text in 繁體中文 and English |
| `data/cards.json` | our own step cards, stretches, warm-up, refuel, plans (English) |
| `data/cards.zh.json` | the same content in Traditional Chinese |
| `data/exercises.json`, `data/images/` | generated from free-exercise-db |
| `tools/build-preview.mjs` | makes `.preview/` for viewing as a Claude artifact (not needed for the real app) |

Exercise photos and the "More detail" text: [free-exercise-db](https://github.com/yuhonas/free-exercise-db), public domain (Unlicense).

<sub>✍️ Claude · 2026-12-01</sub>
