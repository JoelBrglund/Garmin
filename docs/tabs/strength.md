# Strength tab (`app/src/tabs/strength/`)

Shown only when the data has `hevy` (the shell hides the tab otherwise). Everything comes from `summary.strength` (docs/DATA.md); the browser formats and words it (`model.js`, tested in `tests/strength-model.test.mjs`).

## Order

1. **Gym status** (the only raised card): the status word in the display face with its tone dot, the reason sentence, **This week** (sessions, hard sets, volume), **Load against your average** (last 7 days, weekly average of 4 weeks, load ratio with a track whose band is 0.8 to 1.5 on a 0 to 2 scale; the reading is also in words for screen readers). Folds: **Strength signals** (with main lifts, estimated 1RM now and before) and **How this is calculated**.
2. **Muscle balance**: four groups (push, pull, legs, core) as sets per week over a proportional colour bar; **Every muscle** fold with a meter per muscle.
3. **Lift progress**: chips (lifts with 2 or more sessions, most sessions first, up to 8) and a 1RM line chart (`LiftChart.jsx`, local uPlot wrapper loaded on demand: dots, label on the latest value, "Show numbers" table with date, estimated 1RM and best set). Weight units follow the profile (kg or lb).
4. **Recent personal records**.
5. **Muscle freshness**: per group, how long since hard work (4 or more sets) and Fresh or Recovering (fresh again after 2 days).
6. **Recovery after lifting**: the day after lifting and after heavy leg days compared with other days (HRV, resting HR, swim efficiency); needs 8 days or swims in each group, otherwise "Needs more data".

From 1100 px the gym card sits on the left and the other sections on the right.

## Edge cases

- `summary` or `summary.strength` missing while `hevy` exists: a calm card ("Strength numbers are not ready"), nothing else.
- No lifting in 4 weeks: "No lifting in the last 4 weeks." in the balance card; lifts with fewer than two sessions get a sentence instead of a chart.
- `no-hevy` and `bare` variants: the tab is hidden (checked).
- Long exercise names and 320 px or 200% text: the tab uses its own wrapping `List` (the shared `Rows` overflows).

## Not ported

`#demo-hevy` (made-up lifts for a profile without Hevy) is skipped on purpose: the preview needs the old browser Hevy code that the summary replaced.

## Checks

`node --test tests/strength-model.test.mjs`; `node scripts/e2e-strength.mjs` (full, short-history, no-activities, no-summary at 390, 320, 1280 px; hidden tab for no-hevy and bare; chips by mouse and keyboard, folds, Show numbers, forced colors, axe, 200% text).

## Open issues

- The synthetic fixture has odd squat and deadlift 1RM values (above 900 kg); the tab shows them as sent.
- The shared `Rows` and `Tile` grid are not wrapping-safe in narrow raised cards; this tab works around it locally.
