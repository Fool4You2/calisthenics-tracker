# Calisthenics Progression Tracker

A personal, phone-first, offline PWA for tracking calisthenics skill ladders, built from `Calisthenics-Tracker-Spec.pdf` (14 Dec 2026). All data stays on the device (IndexedDB). There is no backend and no account.

Training guidance only. This is not medical software.

## Run it

```bash
npm install
npm test          # engine + storage tests (rules E1-E10, acceptance criteria)
npm run dev       # http://localhost:5173
npm run build     # static site in dist/
npm run preview   # serve dist/ with the service worker, http://localhost:4173
```

## Put it on your iPhone

The app has to be served over HTTPS once; after that it works with no network.

1. Deploy `dist/` to any static host. The build uses relative paths and a hash router, so no rewrite rules are needed:
   - **Netlify:** drag the `dist` folder onto app.netlify.com/drop.
   - **GitHub Pages:** push the repo, then publish `dist/` (for example with the `actions/deploy-pages` workflow).
   - **Vercel:** `npx vercel deploy dist`.
2. Open the URL in Safari, tap Share, then **Add to Home Screen**.
3. Open it once from the home screen while online. From then on it runs offline.
4. Export a backup from **More, Settings, Backup and data** now and then. Deleting the home-screen app deletes its data.

## Layout

```
src/
  data/        skills.ts (skill library, gates, habits; edit criteria here)
               templates.ts (names of the day types; the old Day 1 / Day 2 plans, kept for devices that have them), startingState.ts (what a new device starts with)
               plain.ts (plain-language descriptions of every skill and move, and the glossary)
  engine/      pure functions + tests: progress.ts (E1-E3), gates.ts (E4),
               warnings.ts (E5-E8), dose.ts (E9), body.ts (E10), dates.ts
  form/        drawings of every move: skeleton.ts (jointed figure, reach, blending),
               poses.ts (key positions, equipment and worked muscles per step),
               muscles.ts (where each muscle sits on the figure), form.test.ts
  db/          db.ts (Dexie schema, first-run seeding), backup.ts (JSON export/import)
  ui/          App.tsx (shell, tabs), data.tsx (live data + derived state),
               actions.ts (all writes), screens/, components/
scripts/make-icons.mjs   regenerates the PWA icons
```

Every step has an animated drawing (**More, Form guide**, the step page, the logger and the setup quiz) with the worked muscles lit up. To change a drawing, edit its entry in `src/form/poses.ts`: angles are compass-style (0 up, 90 right), and `npx vitest run src/form` checks that limbs reach their targets and nothing sinks through the floor.

The skill library is seeded into IndexedDB on first launch so it can be edited in the app (open a step, then **Edit criterion**). **Settings, Restore default skill library** brings back the file's version and keeps your logs.

## Rules as implemented

| Rule | Where | Behaviour |
| --- | --- | --- |
| E1 | `progress.ts` | Achieved after N consecutive sessions meeting the target with clean, unassisted sets (N = 2, editable). Manual "I can already do this" override. |
| E2 | `progress.ts` | Available when every non-optional requirement is achieved, maintained or skipped. Optional steps never block. |
| E3 | `progress.ts` | Next up = first non-optional, not-passed, unlocked step. |
| E4 | `gates.ts` | Gates list each condition, percentage, pass only when all pass. "Ideal" items (HS7, PR7) shown but not counted. Never blocking. |
| E5 | `warnings.ts` | (a) active strength skills over the cap, plus a confirm sheet before activating one; (b) >1 straight-arm skill activated or moved up a rung this week; (c) volume, intensity and frequency all up versus last week for one skill. |
| E6 | `warnings.ts` | Every Nth week from the program start is a deload: hold targets halved, banner shown, sessions flagged and excluded from streaks. |
| E7 | `warnings.ts` | Level ≥2 on one joint twice in 14 days: step-back banner. Level 3, or level ≥2 on 3+ days: stop and see a doctor or physio. |
| E8 | `warnings.ts` | 3 most recent sessions on a step with no clean set: suggest previous step and listed regression. |
| E9 | `dose.ts` | Technique daily and short; strength 2-3x a week, warns if trained <24 h ago; 70/30 wall/free until HS6. |
| E10 | `body.ts` | Weighted-step checks and readouts use the latest bodyweight entry. |

## Assumptions

Defaults chosen where the spec was silent or ambiguous. All of them can be edited in the app or in `src/data/`.

**Data model**
- Added `criterion` (display text) to every step. Composite criteria (HS1, HS3, PR3, MU1, MU6, MU8, FL1, BL1, PS1, OA11, FL-H) use the `check` metric: you tick "met cleanly".
- Ranges use the lower bound as the pass target (e.g. "3 x 20-30 s" passes at 3 x 20 s; "5 s building to 30 s" passes at 30 s).
- `altTarget` passes with one clean set at that value (tuck front lever 30 s, tuck back lever 30 s).
- Each-side metrics need the set count on both sides; a set without a side counts for both.
- Weighted steps: MU3 requires added load of at least 20% of the latest bodyweight.
- `Entry.pain` is an array, so one exercise can flag several joints. Pain is counted per logged exercise, so the conservative side wins.
- A session is one logged entry for a step. Two sessions on the same day count as two.
- E8 "clean = false" means a session with no clean set at all.
- Manual statuses are stored as overrides. Progress is always recomputed from logs + overrides, never stored.
- One-arm push-up (OPU) is its own skill, separate from one-arm pull-up (OAP), and parked.
- Added two optional rungs the spec mentions but does not list: PL4b one-leg/half-lay planche and FL3b bent-knee front lever.
- Kinds: HS and OA technique; PR and AB mixed; HSU, PL, FL, BL, MU, CP, HFL, OAP, OPU, PS strength. AB is not straight-arm as a whole, but crane (AB2) and crane-to-handstand (AB3) are flagged straight-arm per step. Pseudo planche push-ups (PL2) and side plank (HFL1) are flagged bent-arm.
- Cross-skill requirements: PR4 needs HS2; PR5 needs HS4; PR6 needs PR3 + PR5; HSU7 needs HS5; HSU8 needs HS6; OA1 needs HS6 + PR6; OA11 needs HS7 + PR7; AB3 needs HS2. PR1, PR2 and AB4 have no requirements.
- Extra gates beyond OA0: press (PR2, CP2, HS5 + pike compression), muscle-up (MU2, MU4, MU5 + transition drills; MU1/MU3 ideal), one-arm pull-up (OAP1, OAP2 + ~15 chin-ups), HSPU (HSU1, HSU2).

**Rules**
- Cap counts active strength skills whose priority is focus or secondary. Maintenance and parked do not count.
- "Newly started" in E5b means the skill was activated this week (the app records the date); "newly progressed" means a straight-arm step was achieved this week. First logs of steps already in your plan don't count, so week one isn't flagged.
- E5c compares this calendar week (Mon-Sun, so far) with last week and needs last week to have data. Volume = sum of set values; frequency = days trained; intensity = highest rung trained, then best set on it.
- Deload cycle starts at first launch (editable "Program start"). Weeks run Monday to Sunday. During deload, rep targets are unchanged; only holds are halved.
- "Persisting pain" = level ≥2 on the same joint on 3 or more days within 14 days.

**Plan and UI**
- The site opens on a welcome screen (`#/welcome`) for everyone; links to a specific screen skip it. Setup then asks for an end goal: any skill, ending at its last non-optional step, or free text. Handstand push-up ends at HSU5 (wall) or HSU8 (no wall). It replaces the spec's dated HSPU roadmap and is shown on Today and Goals.
- Workouts are built by the app (`src/engine/session.ts`) from the goal, level, equipment, training days and past logs. `src/engine/workload.ts` sets the amounts: 50, 70 or 85% of a step's target to start (easy, medium, hard), up after a full good session, held after "too hard", and down after two misses, pain or two weeks off. Devices that already had fixed plans keep them until the person accepts the offer on Today.
- Setup first asks whether the person already works out. If not, four screens follow: goal, equipment, current numbers, and week with intensity. If so, they first add photos of their plan and check what was read, and the last screen asks which days to give to calisthenics, with the gains and losses of each (`src/engine/dayChoice.ts`).
- Plan photos are read on the device with Tesseract (`src/ui/readPhotos.ts`), so nothing is uploaded and no key or server is needed. `src/engine/readPlan.ts` turns the words into workouts: lists, tables and "Day 1" plans, tilted photos included. Typed plans read well; handwriting loses some words. The reader is about 7 MB, is fetched the first time it's used, and is then kept for offline use. Photos are never stored.
- On days with calisthenics, sessions leave out muscles the person's own workout trained the day before, make up for the workout that was replaced, and do a set less of what a neighbouring day trains (`around` in `src/engine/session.ts`).
- Setup's details: Levels are worked out from the numbers (`levelsFrom`), and which skills to train from the goal (`trainingFor`).
- The basics (push-up, pull-up, dip, squat, core) are skills of their own that start from zero. New steps reach existing devices through `src/db/library.ts`, which never touches the person's edits or progress.
- Template items link to library steps where one exists (Wall handstand → HS2, Crane → AB2, Planche lean → PL1, Wall HSPU negatives → HSU3, Pike push-ups → HSU1, Pseudo planche push-ups → PL2, L-sit → CP2, Elbow lever → AB4). Everything else is logged as your own exercise (reps or hold) or a checkbox.
- Weekly habit targets: German hang 2, flexibility 3 (one per stretch), compression drills 2, hollow body 2. Wrist warm-up and handstand practice are daily.
- A new device starts blank instead of with the spec's Appendix A: no body weight or goal weight, no progress, and all equipment unanswered until setup. The default week is a built workout on Monday and Thursday, with rest on the other days, until setup asks for the days. Devices that already have data keep it. Human flag stays inactive without a pole.
- Hold timer: 3 s lead-in (toggle), beeps at start and at target because you can't see the screen while inverted; screen wake lock where the browser allows.
- Stack is the spec's default. Routing is a small hash router instead of a library, so any static host works with no rewrites.
