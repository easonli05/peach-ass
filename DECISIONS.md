# Decisions

Things the blueprint left open, and what I chose. Each is easy to change.

## Exercise matches (free-exercise-db, checked 2026-12-01; licence confirmed as the Unlicense)

| Blueprint | Database entry | Note |
|---|---|---|
| Seated dumbbell shoulder press | `Seated_Dumbbell_Press` | beginner |
| Dumbbell lateral raise | `Side_Lateral_Raise` | beginner |
| Machine chest press | `Leverage_Chest_Press` | beginner |
| Incline push-up (hands on bench) | `Incline_Push-Up` | beginner |
| Dumbbell bicep curl | `Dumbbell_Bicep_Curl` | beginner |
| Cable triceps pushdown (rope) | `Triceps_Pushdown_-_Rope_Attachment` | beginner |
| Dead bug / Plank | `Dead_Bug` / `Plank` | beginner |
| Leg press / Leg extension | `Leg_Press` / `Leg_Extensions` | beginner |
| Goblet squat | `Goblet_Squat` | listed as kettlebell; card says dumbbell or kettlebell |
| Hip adductor / abductor machine | `Thigh_Adductor` / `Thigh_Abductor` | beginner |
| Lat pulldown | `Wide-Grip_Lat_Pulldown` | beginner |
| Seated cable row | `Seated_Cable_Rows` | beginner |
| Back extension | `Hyperextensions_Back_Extensions` | beginner |
| Hip thrust | `Barbell_Hip_Thrust` | **intermediate** in the database. No beginner hip thrust exists; kept because the blueprint asks for it by name and it's the example card. Starts with just the bar. |
| Cable glute kickback | `One-Legged_Cable_Kickback` | **intermediate** in the database; the only cable kickback. The beginner alternative (`Glute_Kickback`) is bodyweight, so kept the cable one. |
| Glute bridge | `Butt_Lift_Bridge` | beginner (the database's "Glute Bridge" is a barbell, intermediate) |
| Seated or lying leg curl | `Seated_Leg_Curl` | card mentions the lying machine works the same |
| Dumbbell Romanian deadlift | `Stiff-Legged_Dumbbell_Deadlift` | beginner; no dumbbell RDL entry. Card teaches the RDL (soft knees). |
| Standing calf raise | `Standing_Calf_Raises` | machine, beginner |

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
- Starting weights (e.g. leg press 20 kg, lat pulldown 15 kg) are guesses for a beginner; machines differ between gyms. She can type any weight and the app remembers it.
- The hip thrust and cable kickback are "intermediate" in the database (see above).
- The body map is a simple drawn figure, not anatomical art.
- Not yet tested on a real iPhone (only desktop Chrome at 375 / 390 / 430 widths, light and dark, offline mode).

<sub>✍️ Claude · 2026-12-01</sub>
