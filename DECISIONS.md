# Decisions

Things the blueprint left open, and what I chose. Each is easy to change.

## Exercise list (free-exercise-db, checked 2026-12-01; licence confirmed as the Unlicense)

**Eason's change, 2026-12-01:** no barbell, nothing risky for a beginner, machines preferred (機械器材). So the free-weight moves were swapped for machines. Every exercise below is "beginner" in the database.

| Region | Exercises (database entry) |
|---|---|
| Shoulders | Machine shoulder press (`Leverage_Shoulder_Press`) · Reverse fly machine (`Reverse_Machine_Flyes`) |
| Chest | Machine chest press (`Leverage_Chest_Press`) · Chest fly machine / pec deck (`Butterfly`) · Incline chest press machine (`Leverage_Incline_Chest_Press`) · Incline push-up (`Incline_Push-Up`, bench) |
| Arms | Machine bicep curl (`Machine_Bicep_Curl`) · Cable triceps pushdown, rope (`Triceps_Pushdown_-_Rope_Attachment`) |
| Core | Dead bug (`Dead_Bug`) · Plank (`Plank`): mat only, the safest core moves, so no machine |
| Front of legs | Leg press (`Leg_Press`) · Leg extension (`Leg_Extensions`) · Hack squat machine (`Hack_Squat`) |
| Inner thighs | Hip adductor machine (`Thigh_Adductor`) |
| Upper back | Lat pulldown (`Wide-Grip_Lat_Pulldown`) · Seated cable row (`Seated_Cable_Rows`) · Straight-arm pulldown (`Straight-Arm_Pulldown`) · Machine row (`Leverage_Iso_Row`) |
| Lower back | Back extension bench (`Hyperextensions_Back_Extensions`), bodyweight only |
| Glutes 🍑 | Glute bridge (`Butt_Lift_Bridge`, mat) · Hip abductor machine (`Thigh_Abductor`) · Cable glute kickback (`One-Legged_Cable_Kickback`) · Single-leg glute bridge (`Single_Leg_Glute_Bridge`, mat) · Cable pull-through (`Pull_Through`) · Step-up with knee raise (`Step-up_with_Knee_Raise`) · Band side walk (`Monster_Walk`) |
| Back of legs | Seated leg curl (`Seated_Leg_Curl`) · Lying leg curl (`Lying_Leg_Curls`) · Swiss ball leg curl (`Ball_Leg_Curl`) |
| Calves | Seated calf raise (`Seated_Calf_Raise`) |

Removed from the blueprint list: barbell hip thrust (the database has no hip thrust machine; the glute bridge is the same movement without the bar), seated dumbbell press, dumbbell lateral raise, incline push-up, dumbbell curl, goblet squat, dumbbell Romanian deadlift (hip hinge with free weights is the riskiest for a beginner's back), standing calf raise machine (weight sits on the shoulders; the seated one doesn't). Cable glute kickback is "intermediate" in the database but is a light cable machine move, kept as the only machine glute option with photos besides the abductor.

**Stretches.** Photos used where the database has the same stretch: cross-body shoulder (`Shoulder_Stretch`), triceps (`Triceps_Stretch`), child's pose (`Childs_Pose`), hamstring (`Seated_Floor_Hamstring_Stretch`), wall calf (`Calf_Stretch_Hands_Against_Wall`). The standing quad stretch uses `Standing_Elevated_Quad_Stretch`, so the card teaches the foot-on-bench version (easier to balance) to match the photo. Doorway chest, butterfly, figure-4 and the bench lat stretch have no matching photo, so they show a simple picture tile instead of a wrong photo. Core and lower back share child's pose (cobra skipped: one stretch per region is enough).

## App behaviour
- **Body map tap vs. picking several.** Tapping a region highlights it and opens its list (as written). To pick several, use the ＋ buttons in the list under the body, or "Add to my workout" on a muscle page; picked regions show filled on the map, and a "Build my workout" bar appears.
- **Exercise page outside a workout** has no set tracker (logging happens only in a session, so "workouts this week" stays honest). It has a **Do this now** button that starts a short guided workout with that exercise first.
- **Build my workout** takes exercises round-robin from the picked regions, max 5. If that gives fewer than 4 (e.g. only Calves), it tops up from the full-body plan.
- **Start a workout** rotates plans by how many workouts she's done: 2 days = lower, upper; 3 days = lower, upper, full body; 4 days = lower, upper, glutes + core, full body.
- **Rest timer** also runs between exercises (after rating), not only between sets. It keeps time from a timestamp, so it survives the screen locking; a soft chime plays at the end and the app asks the phone to stay awake during a workout.
- **Progression steps:** dumbbells = next pair in a typical rack (1 kg steps up to 10 kg, then 2–2.5 kg); machines = +5 kg ("next pin"); cable = +2.5 kg; barbell = +2.5 kg; bodyweight = +2 reps; plank = +5 s. "Hard" twice in a row suggests one step lighter next time.
- **"Weight increase"** (summary line and badge) means she used more than the previous time on that exercise. An "Easy" rating shows as "Next time: …".
- **Weekly streak:** weeks run Monday to Sunday. The current week adds to the streak once the goal is hit and never breaks it while still in progress. Two workouts on one day count as one gym day.
- **Units:** everything is stored in kg; lb mode converts for display (rounded to whole pounds).
- **Backup:** Export downloads a JSON file. Because iOS file saving can be fiddly, there's also **Copy backup text** (paste into Notes) and **Paste a backup** for importing.
- **Reset** asks twice inside the page (Safari's pop-up dialogs are avoided).
- **Fonts:** the iPhone's own rounded system font for headings and SF for text. No web fonts, so nothing loads from outside and it all works offline.
- **Preview build** (`tools/build-preview.mjs`): makes a copy for viewing as a Claude artifact. It turns off the service worker, keeps routes in memory and adds a "fill with sample workouts" button. None of that is in the real app.

## Not sure / please check
- Starting weights (e.g. leg press 20 kg, lat pulldown 15 kg, most machines 10 kg) are guesses for a beginner; machines differ between gyms. She can type any weight and the app remembers it.
- Cable glute kickback is "intermediate" in the database (see above).
- The body map is a simple drawn figure, not anatomical art.
- Not yet tested on a real iPhone (only desktop Chrome at 375 / 390 / 430 widths, light and dark, offline mode).

<sub>✍️ Claude · 2026-12-01</sub>

## Languages (Eason, 2026-12-01: "make the app in traditional chinese, have both language option")
- **Traditional Chinese (Taiwan) is the default.** English can be picked on the first onboarding screen (中文 / English) and any time in Settings → 語言 / Language. The choice is saved on the phone and in backups.
- App text lives in `js/i18n.js`. Exercise content stays in `data/cards.json` (English); `data/cards.zh.json` overlays the Chinese names, steps, "feel it in / not in", tips, stretches, warm-up and food ideas. Edit that file to change any Chinese wording.
- Wording follows common Taiwan gym words (腿推機, 滑輪下拉, 坐姿划船, 棒式, 臀橋…) and keeps the same plain, friendly tone ("屁股", not jargon). Weights stay in kg / lb.
- "More detail" (更多細節) stays as the database's original English text; the label says so.
- Workouts now remember their plan or muscles, so their names switch language too. Older records keep the name they were saved with.

<sub>✍️ Claude · 2026-12-01</sub>

## Offline setup (Eason, 2026-12-01)
- **Before:** the service worker's install cached the app *and* all 52 photos with one `cache.addAll()`. That is all-or-nothing, so one dropped photo request (bad gym signal) failed the whole install and left no offline copy.
- **Now, install:** caches only the app shell (pages, code, data, icons) with `addAll`, fetched with `cache: 'reload'` so an update never stores an old copy from the browser's HTTP cache (GitHub Pages lets browsers keep files for 10 minutes). Then `skipWaiting()`.
- **Photos:** filled in the background, one at a time; each one that fails is skipped. The fill runs when the new version activates and every time the app opens or comes back online, so missing photos get retried. Opening an exercise still caches its photos too.
- **Activate:** only once the new shell is fully cached are photos *moved* out of older `peach-ass-*` caches, one at a time (copy, then remove from the old cache), so two full sets never need to fit in storage at once. An old cache is deleted when it's empty. If storage runs out mid-move, the old cache stays and the app still shows photos from it; the move finishes on a later open. The move never stops the new version from taking over, and an update doesn't download the photos again.
- **The fill starts after that move,** from the page (on load, when it comes back online, and when a new version takes over), so the browser doesn't cut it short; it rechecks what's missing before each batch.
- **Settings → About** shows "可以離線使用 ✓ · 照片 51 / 52" / "Works offline ✓ · photos 51 / 52", with a "下載缺少的照片 / Download missing photos" button while any are missing.
- **Updates show without closing the app (Eason, 2026-12-01, after 留言板 didn't appear on Ruby's phone):** the new worker takes over the open page, but the page kept running the old code until she fully closed and reopened the app. Now, when a new version takes over (never on the very first install), the page reloads itself at a safe moment: right away on Home, the body map, a muscle or exercise page, Progress or the notes view; otherwise at the next move to one of those, or when the app goes to the background or comes back. Never during a workout, the coach, onboarding or Settings, and never while a text field has focus. At most one reload per 30 seconds, so it can't loop. Phones on v34 or older still need one full close and reopen to get this. <sub>✍️ Claude · 2026-12-01</sub>
- **A photo that isn't cached while offline** shows a soft tile with the peach logo and "連上網路後，照片就會出現。" instead of a broken image. On an exercise page the whole demo becomes the tile, even if only one of its two photos is missing.

<sub>✍️ Claude · 2026-12-01</sub>

## Ariel Yu demo links (Eason, 2026-12-01)
- Optional "▶ 看 Ariel 示範 / Watch Ariel's demo" buttons link to public Instagram Reels by Ariel Yu (@arielyu.fit). They are plain links that open the Reel in Instagram or Safari. Nothing of hers is downloaded, embedded, copied or re-hosted (no videos, captions or thumbnails). Credit with a link to her profile is in Settings → About.
- **Edit `data/videos.json` by hand to add or change links.** `exercises` uses the exercise ids from `data/cards.json`; `warmup` shows on the warm-up screen; `regionTips.lower` shows "常見錯誤 / Common mistakes" on the front-of-legs, inner-thighs, glutes, back-of-legs and calves pages, and `regionTips.upper` on arms and upper back (shoulders, chest, core and lower back get none). Only `https://www.instagram.com/…` links are accepted; anything else, an empty list or a missing/broken file just shows no button.
- The optional `"warning": "skip23"` field shows a peach safety box above that link: only follow moves 1 and 4, skip 2 and 3 (hard on the shoulders).
- The Reels need internet (a small "需要網路 / Needs internet" note says so); the step cards stay the main teaching offline. After editing the file, bump `VERSION` in `sw.js` so phones fetch it.
- `data/videos.json` is cached by the service worker on a best-effort basis (`OPTIONAL` in `sw.js`), not in the must-have SHELL list: a missing or broken links file must never stop the app from installing for offline use (Codex review, round 1). The `warning` box also shows on "常見錯誤 / Common mistakes" links.

<sub>✍️ Claude · 2026-12-01</sub>

## Drawn exercise thumbnails (Eason, 2026-12-01)
- The small thumbnails on the muscle-list cards are **our own drawings** (`data/thumbs/<exercise id>.svg`, one per exercise in `data/cards.json`): a woman in grey, with the target muscle in coral, on a rounded cream tile. They replace the database's start photo only in that small slot; the start/end photo demo on the exercise page is unchanged. (Favourites and the workout's "today's exercises" list are text-only, so they have no thumbnail.)
- If a drawing is missing or fails to load, the card falls back to the exercise's start photo, then to the peach logo tile.
- The service worker caches them best-effort (listed from `data/cards.json`, ~84 KB in all): a missing one never blocks the offline install, and any that failed are retried on the next online open. Unlike photos, thumbnails are **not** carried over from an older version's cache on update: each version fetches its own, and every thumbnail download skips the browser's HTTP cache (`cache: 'reload'`), so a changed or removed drawing is never stuck on an old copy (Codex review). Bump `VERSION` in `sw.js` after adding or changing one.

<sub>✍️ Claude · 2026-12-01</sub>

## Offline fix check (Eason, 2026-12-01)
Checked against his list a–e: already done (commits `9d34349`, `4c62fec`), nothing changed. One deliberate difference: `data/videos.json` and `data/thumbs/*.svg` are cached during install but **best-effort**, not inside the all-or-nothing `cache.addAll(SHELL)`, so a missing optional file can never break the offline install (raised in two Codex reviews). All four of his tests rerun and passing.

## Body map with real muscle shapes + recovery colours (Eason, 2026-12-01)
- **Shapes:** muscle polygons from react-body-highlighter (MIT, github.com/giavinh79/react-body-highlighter), copied as plain point data into `js/bodydata.js` with the MIT notice; no React. Front and back views; head, neck and knees are plain grey.
- **Regions:** Shoulders = front + back deltoids · Chest · Arms = biceps, triceps, forearms · Core = abs, obliques · Front of legs = quadriceps · Inner thighs = adductors · Upper back = trapezius, upper back · Lower back · Glutes = gluteal · Back of legs = hamstrings · Calves (incl. soleus). The library's front-view shape named "abductors" actually sits on the **inner** thigh, so it is drawn as Inner thighs (painting it as Glutes would light up the inner thigh as "glutes"). Work on the abductor muscle (hip abductor machine) still counts towards Glutes in the recovery colours, because that uses each region's muscles.
- **Names** are real buttons in two columns beside the figure (15 px, at least 44×44), with thin lead lines; the layout pushes names apart so they never overlap. Tapping a name or a shape opens that region. Under 320 px wide (narrower than any iPhone) the names hide and the muscle list below the figure does the naming.
- **Recovery:** for each region, the last saved workout with at least one set of an exercise whose primaryMuscles belong to it: under 24 h "今天休息 / Rest today", 24–48 h "恢復中 / Recovering", over 48 h or never "可以練 / Ready". Colours are tokens (`--rec-ready` soft green, `--rec-recovering` soft peach, `--rec-rest` muted rose) with dark-mode versions; outlines are at least 4.5:1 against the page and every fill, in both themes.
- **Home:** "今天推薦 / Ready today" lists up to 3 ready regions (the ones trained longest ago first, then body-map order), with "從這些開始 / Start with these" building a workout from them; when nothing is ready: "今天適合休息或伸展 🍑".
- **Unused photos:** none to delete. `data/images` holds only the 26 photos in use (20 exercises + 6 stretches); the old ones were removed when the list switched to machines (`af6e7d4`).
- Tested with Playwright's clock control (no debug code added to the app).
- After Codex review: "Start with these" uses only the ready regions (no top-up, so the workout can be shorter); workouts with exercises from before the machine-only list still count (their muscles are kept in `LEGACY_MUSCLES` in `js/progress.js`); recovering lasts up to and including 48 h; a workout's time is its valid `endedAt`, else `startedAt`, and a time more than an hour in the future is ignored; a picked shape keeps the high-contrast outline (thicker); every row in the muscle list also shows its status (the text version of the colours); Front/Back are plain toggle buttons and keyboard focus stays put after a redraw; the offline photo fill now downloads one photo at a time (it was 3).

<sub>✍️ Claude · 2026-12-01</sub>

## One flexible workout per day (Eason, 2026-12-01)
- **One open workout ("today's workout") at a time.** Home ("Start a workout", "Start with these"), the body map's "Build my workout", a muscle page's "＋ 加入今天的訓練" (all its exercises), the ＋ on an exercise card, and an exercise page's button all open today's workout, or **add** to it if one is open. An exercise page's "現在就做 / Do this now" now opens a workout with just that exercise (before, it built a whole workout for that muscle); she adds more as she likes.
- **Inside:** today's list is always shown under the set tracker. Tap any exercise to jump to it; remove one that has no sets; "＋ 加動作 / Add exercise" opens a picker (muscle → exercise, with recovery status). Plan is 3 sets, but "下一個動作 / Next exercise" works after any number, and after 3 sets "＋ 再一組 / One more set" adds bonus sets. The Easy / Just right / Hard question comes when she leaves an exercise with sets (next, jump, add, finish); adding sets after rating asks again. Moving never ends the workout; only "完成今天的訓練 / Finish today's workout" does, with a confirm (or "close it" if nothing was logged).
- **Flow:** warm-up once when the workout opens → exercises in any order → stretches for every region with sets → refuel → summary listing every exercise with its sets.
- **Home:** "繼續今天的訓練 ›" while one is open. After 6 hours open, Home asks "要完成上次的訓練嗎？" with Finish (if any set was logged) or Discard (only if none), and the app no longer jumps straight into it.
- **Data:** still one session record per workout, items only with sets, regions from those items; the label follows the muscles trained (e.g. "臀部 + 肩膀 + 手臂"). Old records and an old open workout keep working; nothing is migrated.
- The muscle page's old "＋ Add to my workout" (pick for Build my workout) is replaced by "＋ 加入今天的訓練"; picking several muscles still happens with the ＋ buttons on the body map.

<sub>✍️ Claude · 2026-12-01</sub>

## 公主 mode cheers (Eason, 2026-12-01)
- **All lines live in `data/cheers.json`** (edit by hand; bump `VERSION` in `sw.js` afterwards), grouped by moment with `zh` and `en` lists: `warmupDone` (banner on the first exercise after the warm-up), `setDone` (a line in the rest timer on about 1 set in 3), `exerciseDone` (toast after rating), `heavier` (instead, when she lifted more than last time; `{delta}`), `workoutDone` (summary headline), `weeklyGoal` (on the summary when this workout reaches the week's goal; `{n}` = weeks in a row), `restDay` (Home when nothing is ready), `welcomeBack` (Home when the last workout was 7+ days ago), `fromEason` (a 💌 "Eason 說： / From Eason:" note on about 1 summary in 4). `{name}` is also supported.
- A random line per moment, never the same line twice in a row (the last line per group is saved with her data).
- **Glute-day tease (`teaseGlutes`):** English only, by Eason's request, so it shows in English even when the app is in Chinese; the "Eason 說： / From Eason:" label follows the app language. On a workout with at least one glutes exercise with sets, it replaces the `fromEason` note (never two notes). It is the only place that teases about her body; every other line praises effort, strength and showing up.
- **Settings:** "公主模式 👑 / Princess mode" (on by default; off = the plain messages, no notes) and under it "調皮模式 😛 / Cheeky mode" (on by default; off = glute days get the normal notes). The "{name}公主" greeting on Home stays either way.
- `data/cheers.json` and `js/cheers.js` are in the service worker's SHELL; a missing or broken cheers file just means plain messages.
- After Codex review: a workout keeps *which* line was picked (not the text), so lines follow later language and switch changes; Home's rest-day and welcome-back lines stay the same all day; `weeklyGoal`, `restDay` and `welcomeBack` got two extra lines each (written by Claude, edit or delete freely).

<sub>✍️ Claude · 2026-12-01</sub>

## Coach tab and server connection (Eason, 2026-12-01)
- **Server:** Eason's `peach-ass-server` on the Mac mini, public only through Tailscale Funnel at `https://easons-mac-mini.tail249711.ts.net:8443`. Calls follow `CONNECT-APP.md` in that repo. The service worker never touches these calls (it only handles same-origin GETs), so the rest of the app stays fully offline.
- **Setup:** Settings → "連接教練 / Connect coach" (address, token, "Test connection" = `/health` then `/coach/usage`, status line), or the one-tap link `…/peach-ass/#setup=<base64 of {"url","token"}>`. The link is read before routing, removed from the address bar at once, and shows "教練已連接 👑". Address and token live under their own localStorage key (`peach-ass-server`), never in her app data or backups; the token is never shown again ("已連接 ✓" + "中斷連接 / Disconnect"). Only https addresses, plus http on localhost for testing.
- **Coach tab (5th tab, crown):** "本週回顧 / This week" from `/coach/weekly` (asked at most once a day per language and princess setting, and only cached once her latest workouts are on the server); chat bubbles (hers right, coach left), typing dots, the four quick chips, a 500-character box; `princessMode` from the Settings switch and `lang` from the app language.
- **Chat storage:** the last 30 messages are kept in her app data (`coachChat`), so they are in backups and in the server's backup copies, by Eason's choice; the last 6 go as `history`. Only real answers join the chat: a budget, daily-limit, refusal or error reply shows as a dashed note, and her question goes back into the box.
- **Ask from anywhere:** "問教練 👑 / Ask coach 👑" on each exercise page (`screen: exercise`) and on the workout screen (`screen: workout`) opens the Coach tab with "關於<name>：" typed and an "關於：<name>" tag; the context is sent with the next question only.
- **Sync:** right after connecting, and after each finished workout, the app backs up (`PUT /sync`). On 409, if the server has workouts this phone doesn't (by session id), nothing is sent: Settings (and a note on the Coach tab) offers "還原較新的版本" or "保留這支手機的版本"; otherwise it sends again on top of the server's version. Before a coach call, unsynced data is backed up first (waiting at most 8 s). "從伺服器還原 / Restore from server" is in Settings (one extra confirm when the phone has workouts) and on the first onboarding screen when connected; it uses the same checks as Import backup.
- **Offline / not connected:** "教練需要網路，練完再聊 👑" and "還沒連接教練" (ask Eason for the link).
- Credits: "AI 教練：Claude（Anthropic）".
- After Codex review: a one-tap link is accepted only for Eason's server (compared as a SHA-256 of its address, so the public repo doesn't spell it out); uploads, restore and "keep mine" run one at a time, a workout finished during an upload is sent in another pass, and replies from before a disconnect, reconnect or restore are ignored; her question joins the saved chat only together with a real answer; a weekly card that failed is retried when the phone comes back online, and its daily cache belongs to that server; "立即備份" always sends; the manual form keeps the connection only if the test passes.

<sub>✍️ Claude · 2026-12-01</sub>

## Cheeky mode switch hidden (Eason, 2026-12-01)
- "調皮模式 😛 / Cheeky mode" is no longer in Settings. The glute-day tease is simply part of princess mode: on whenever princess mode is on, off when it's off. A saved or restored `cheeky: false` is ignored. The `set.cheeky` texts stay in `js/i18n.js` unused, in case the switch comes back.

<sub>✍️ Claude · 2026-12-01</sub>

## Same style, less AI wash (2026-12-01)
Eason: "what about using current style but not ai washed". The cream and peach, the rounded headings, the big buttons, the Home greeting block, the body drawing and the tab bar stay. What went, all in the last section of `css/app.css`: the soft shadow on everything (`--shadow` is `none`), the white card around every block (blocks now sit on the page, split by a hairline), capital-letter labels, the number tiles on Home and Progress, the icon boxes on the two Home buttons, the status pill under each exercise name. A filled or outlined shape is kept only where it has a job: the rest timer, the set being logged, a question that needs an answer, the coach's weekly note. Text that used to sit on white now sits on the page colour, so link and tab text use a darker peach (`--accent-text`, 5.16:1) and the green is one step darker (5.30:1). No markup, data, storage, sync or coach code changed. <sub>✍️ Claude · 2026-12-01</sub>

## Home greeting follows Princess mode (2026-12-01)
Eason: "the 公主 wording should be within the princess mode". With Princess mode on, the Home heading is still "Ruby公主" / "Princess Ruby". With it off, it is the plain name, or "你" / "there" when no name is saved. The coach's hello line already followed the mode. <sub>✍️ Claude · 2026-12-01</sub>

## Connecting the Home Screen app (Eason, 2026-12-01)
- On iPhone, a web app added to the Home Screen has its own storage, separate from Safari, and links always open in Safari. So the one-tap link connects Safari only.
- Inside the app, a "貼上設定連結 / Paste the setup link" box (Coach tab when not connected, and Settings → 連接教練) takes the link, or the whole chat message containing it, with the same checks as the link itself (Eason's server only). After the link opens in a browser tab, the message says to paste it in the Home Screen app too.

<sub>✍️ Claude · 2026-12-01</sub>

## 留言板: notes from Eason (Eason, 2026-12-01; read-only for Ruby, same day)
- **Home:** under the greeting, a card with Eason's latest note, styled like the summary's "Eason 說" note (💌, dashed border), with its time ("剛剛", "3 小時前"). Tapping it opens the last 20 notes, newest at the bottom.
- **Read-only:** Eason writes (and deletes a typo) on his own page on the server, "給公主的留言" (`/notes/write`, his eason token, addable to his Home Screen). Ruby only reads: no hearts, no replies; her token can't write at all, and Eason's token can't reach her backups or coach. A first version with hearts and replies was replaced the same day at Eason's request.
- **Updates:** only while Home or the notes view is open and the app is in front: the server's live stream when it works (reconnecting after its 10-minute limit), otherwise a check every 20 seconds; plus one check whenever the app comes back to the front. Nothing runs in the background or while offline. A note Eason deletes disappears from her phone at the next check.
- **Unread:** a new note she hasn't seen puts a small peach dot on the Home tab; seeing the card (or the notes view) clears it.
- **Offline / not connected:** offline, the last notes kept on the phone still show (own storage key, not in backups); not connected, the card is hidden. No error either way.

<sub>✍️ Claude · 2026-12-01</sub>

## No zooming (Eason, 2026-12-01: "lock zoom")
- The page can't be zoomed: no pinch zoom (iOS gesture events and two-finger moves are stopped, and the viewport says `maximum-scale=1, user-scalable=no` for browsers that honour it), no double-tap zoom (`touch-action: manipulation`), and every text field is at least 16 px so tapping one doesn't zoom in (the paste box was 13 px). The layout already follows the phone's width (iPhone 14 Pro 393 pt, 16 Pro 402 pt look the same) and stays phone-width (max 560 px) on bigger screens.
- Trade-off Eason accepted: she can't zoom in to read; the app's text is already large.

<sub>✍️ Claude · 2026-12-01</sub>

## wger.de as an extra tutorial source (Eason, 2026-12-01)
- Our step cards stay the main teaching; wger only adds. `tools/build-wger.mjs` (one-off, cached, ~1 request a second, no account) matched our 20 exercises to wger and wrote `tools/wger-matches.json` (confidence, alternatives, what was kept or skipped and why) and `data/wger.json` + `data/wger/images/`. The app never calls wger.
- **Pictures:** only reusable licences (CC BY-SA 3.0/4.0, CC BY 4.0, CC0) with an author; plus checked by eye: pictures with a copyright notice, a commercial watermark, the same commercial style or from the same uploader as watermarked ones, near-copies, and one that shows another move were skipped (reasons in the script). Kept: 7 pictures for 4 exercises (Everkinetic line drawings and one plank drawing). At most 2 per exercise.
- **Descriptions:** none of our 20 has Traditional Chinese on wger (the plank's Chinese text is Simplified, so it isn't used); English is shown with a note. Three were left out after reading them (abduction text contradicts itself; adduction text is unclear and cut off; the triceps text is about a lat bar, she uses the rope).
- **App:** "另一個角度 / Another view" under our demo (never instead of it), each picture with "author · licence · wger.de"; "wger 說明 / wger description" under 更多細節, collapsed, with its credit and "follow the steps above if it differs"; About & credits line with a link. `data/wger.json` and the pictures are filled in the background with the photos (not the install step) and work offline after that.
- After Codex review: the dead bug text was also left out (nearly all of it appears in a 2021 article with no CC grant); the shoulder-press drawings are credited to Everkinetic (wger said "wger.de"; corrected from Wikimedia Commons); every picture records its resize (sizes) and every text its plain-text conversion, shown as "已縮小 / resized" in the credit; credit links must be https and pictures must come from `data/wger/images/`; picture file names carry a hash of their bytes and pictures no longer listed are cleared from the phone's cache; `data/wger.json` loads after the first screen.
- Eason checks the matches before this goes live.

<sub>✍️ Claude · 2026-12-01</sub>

## Princess lock from Eason's server (Eason, 2026-12-02: "whenever i tell u to lock it down u lock vice versa")

- Eason locks or unlocks princess mode for Ruby on his server (`npm run princess -- lock|unlock`). While locked, princess mode is off in the whole app (Home greeting, cheers, the coach) and the 公主模式 switch is hidden in Settings. Her own setting is never changed: unlocking brings back exactly what she had chosen, on or off.
- The app asks the server when it opens, when it comes back to the front and when it comes back online. On Home and the notes view it also hears a change live on the notes connection, within a few seconds. A change redraws Home, the body map, muscle and exercise pages, Progress, the notes view and Settings straight away (not while she's typing); during a workout, the coach or onboarding it applies from the next screen.
- Offline or the server unreachable: the last known lock. Not connected to the server: never locked.
- The coach obeys the lock on the server side as well, so it holds even on a phone that hasn't updated yet.
- **Settings → About** now shows the running version ("版本 v37"), so Eason can see which version a phone has.

<sub>✍️ Claude · 2026-12-02</sub>

## Eight more hip, back and leg exercises (Eason, 2026-12-02: "more hip and back and legs", then his pick of all 8)

- Added from free-exercise-db (public-domain photos, same as the others), each with our own 中文/English step cards, feel-it / not-in lines, cues and a starting weight: single-leg glute bridge, band side walk (monster walk), cable pull-through, step-up with knee raise, hack squat machine, Swiss ball leg curl, straight-arm pulldown, machine row. All beginner level in the database; no barbell; no weight on the shoulders except the hack squat (below).
- They are listed after the original exercises in their muscle groups (the table above), so the planned workouts (lower, upper, glutes, full) are unchanged; she finds the new ones on the body map, the muscle pages and "add an exercise".
- Two notes on the photos: the step-up photo shows dumbbells, and the card says to start without them; the machine-row photo has no chest pad, so the card says to use one only if the machine has it. The band side walk card teaches walking sideways (Eason's 彈力帶側走); the database's text and wger's describe walking forward.
- New equipment labels: Band (彈力帶), Ball (抗力球).
- Thumbnails drawn in the same style by `tools/draw-thumbs.py` (the first 20 came as a finished set).
- wger: Eason's matches (#1740, #2665, #1751, #981, #1414, #1726, #1725; none for the ball leg curl). No wger text for the hack squat (his table), the band side walk (it walks forward) or the step-up (a plain chair step-up). The two pictures in his table (#599, #598, by "barry") are **used at his choice** ("use", 2026-12-02) after he was told they look like commercial renders with a faint logo-like square.
- **Hack squat kept at Eason's choice** ("keep", 2026-12-02) although its pads rest on the shoulders, the one exception to "no weight on the shoulders". It starts at 0 kg (the sled alone, no plates; the app says "不加槓片"). **Step-up kept** ("keep") although its photos show dumbbells and not the foot on the box: the card teaches it.
- The band side walk card covers the photo's set-up (band at the ankles = harder; above the knees = easier), and the database's English text is hidden for it (`dbText: false` on the card).

<sub>✍️ Claude · 2026-12-02</sub>

## Two more chest exercises (Eason, 2026-12-05: "lets add more workout for the chest into the app", then his pick of 2)

- From a shortlist of 8 (incline press machine, standing and low cable crossover, Smith machine bench press, incline push-up, dumbbell bench press, incline dumbbell press, dumbbell flyes), Eason picked the **incline chest press machine** and the **incline push-up**. Both are free-exercise-db entries (public-domain photos), beginner level, with our own 中文/English cards, feel-it / not-in lines, cues and a start.
- They come after the two existing chest exercises on the chest page, so the planned workouts are unchanged.
- The incline press comes in two kinds: weight-stack and plate-loaded (the database photo shows plates). So it starts at 0, like the hack squat: on a stack machine she logs the lightest pin she uses; on a plate machine she logs 0 kg for the machine alone, then the plates she adds (Iris round 1). The return cue fits both ("slow return, no rest at the bottom"). The push-up is reps, start 8; the card says a wall or kitchen counter at home works too, and to go lower only when 12 feel easy. Its photo shows hands on a box; the card teaches a bench.
- wger: #1111 "Push-Ups | Incline" for the push-up (text only, CC BY-SA 4.0, anon1337). None for the incline press: wger's closest (#1773) is written for one brand's machine (Eason, "No wger text").
- Thumbnails drawn by `tools/draw-thumbs.py` in the same style.

<sub>✍️ Claude · 2026-12-05</sub>
