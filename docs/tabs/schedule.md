# Schedule tab (`app/src/tabs/schedule/`)

Question the tab answers: what am I training in the next 7 days, and am I keeping to it? Plan rules, goals, easy weeks and tempo steps are unchanged from the old tab (docs/DESIGN.md "Schedule tab"); this page records what changed in the rebuild.

## Planner inputs (task A)

`lib/schedule.js` no longer calls `readiness()` or `trainingStatus()` (the stub `lib/analysis.js` is deleted). `planInputs(today)` reads the Python summary (docs/DATA.md):

| planner needs | read from | notes |
|---|---|---|
| recovery level | `summary.recovery.verdict.level` | `go`, `steady`, `easy`, else `unknown`. A verdict older than `SCH.verdictMaxAgeDays` (2 days) before the planned day counts as `unknown`, so a week without sync does not hold the plan back. |
| `ts.chronic` | `summary.training.load.cardio_weekly_avg_28d` | 4-week weekly cardio average (0 without a summary) |
| `ts.load7` | `summary.training.load.cardio_7d` | |
| `ts.ratio` | `summary.training.load.ratio` | `null` without data |
| `ts.key` | `summary.training.status.key` | same keys as the old status (`overreaching`, `unproductive`, `detraining`, `recovery` ...) |

Mapping of the old score to levels (`SCH.lowLevels`, `SCH.freeDayLevels`):

- score under 55 (`lowReadiness`) is `easy`: no extra cardio today and tomorrow, no tempo bike, no free-day session, target 10% lower.
- score 55 to 65 is `steady`: only the optional free-day session is blocked (it needed 65 before).
- 65 and above, or no score, is `go` or `unknown`: everything allowed.

`buildSchedule()` returns `verdict` (the level) instead of `rd`; `suggestGoal(ts, level)` takes the level. Python rounds loads to 0.1 and the ratio to 0.01; no golden value moved because of that.

Without a summary (`null`) the planner uses the standard week and the fallback target (250 times the goal multiplier), as it did for an empty history.

### Test values

`app/tests/schedule-plan.test.mjs` is the old `tests/js/schedule.test.mjs` (removed in the cleanup). All golden values for the fixture kept their numbers exactly (targets 539 / 490 / 343, planned 547 / 498 / 356, minutes 665 / 635 / 550, the plan layout, the calendar events, adherence rows, the tempo sets). What changed and why:

- Tests that used `readiness().score` and `trainingStatus()` now read `planInputs()`; the fixture's numbers are pinned (`ratio 0.84, chronic 461.6, load7 388.1`; the old code gave 462 unrounded, the "why" line still says 462).
- "low readiness" became "an Easy verdict": the tired-data fixture edit was replaced by setting the verdict level to `easy` (same intended behaviour). The recover target check now expects 10% off (`490 * 0.7 * 0.9`), as before. New tests: old verdict ignored, unknown word and missing summary, `steady` blocks only the free-day session (a 500-load scenario shows it), `suggestGoal` with levels.
- Planner sentences changed: "Readiness is low, so no extra cardio today." is now "Recovery says take it easy, so no extra cardio today."; "Readiness is low, so the next two days stay easy." is "Recovery says take it easy, so the next two days stay easy."; the recover suggestion reasons name recovery, not readiness.
- Hand-built `scenario()` datasets get a summary from `tests/schedule-helpers.mjs` (`withTraining`, same arithmetic as `fetch/calc_fitness.py`, checked once against the Python output).

### The two warnings that could never fire: deleted

"Lower lift the day before your harder swim" and "Two hard sessions in a row" are removed from `planWarnings()`. The harder swim is by definition on a day with fresh legs (no lower lift that day or the day before), and the single tempo bike is placed at least 2 days from it, so neither could be produced; keeping dead rules hides that the plan has no such warning. The test now sweeps 648 layouts and asserts that only "No rest day" can appear and that both conditions are excluded by construction. If a rule is added that can create two hard days in a row, add the warning back together with a test that fires it.

## Layout (top to bottom)

1. **Training plan**: tiles (cardio load planned with a thin bar against the target, training time), the **week strip** (the one memorable element: seven columns with weekday, date numeral, a badge per session, a load bar and number; today ringed in chalk; ringed badge = done, dimmed = skipped; each column jumps to and focuses its day), the goal segment (Improve, Maintain, Recover; a dot marks the suggested goal), the goal sentence, and "Suggested now ... Switch to X" when the suggestion differs. An "Easier week" chip sits by the title.
2. **Worth a look**: only when the planner has a warning (a `Banner`).
3. **Seven day sections**: weekday in the display face, date, "Today" pill, Add. Today is the raised card (spans both columns from 1100 px). One row per session: badge, title (ellipsis), status chip (Done, Skipped, Optional; a check only on phones), minutes, and a "More options" button (Move, Remove for standard sessions; Skip for extra cardio; Restore for skipped; Mark not done for a ticked climb). Climbing shows a native `select` for the length (90 to 240 min, 15 min steps, `aria-label` "Climbing length, N minutes", focus kept after the change) and a Mark done button (a check on phones).
4. **Last 7 days** (fold): done and missed counts, rows with status; a missed row offers Skip, Mark done (climbing) and "Add on Sat" for recent swims and lifts; a done climb has its length picker.
5. **How the plan is made** (fold): goals, the numbers behind this week (`plan.why`), easier week, harder bike, fixed week, running, target, done and missed, "Saved on this device", and "Reset to the standard week".
6. **Google Calendar** (fold, `CalendarCard.jsx`, unchanged): every save goes through `schedSave()`, which calls `calendarSyncSoon("edit")`.

Two columns from 1100 px (the summary is capped at 760 px; days sit in two columns). Add and Move are `Sheet`s (focus trap, Escape, focus back to the opener).

## State

localStorage key `garmin-schedule-v1`, same shape as before (`goal, moves, done, skip, custom, improveSince, capSince`); loading fills missing fields, falls back for an unknown goal or broken JSON, and drops entries older than 14 days. `tests/schedule-state.test.mjs` pins the key, the shape, an old saved plan and the edits (`lib/schedule-actions.js`: `setGoal`, `toggleSkip`, `toggleDone`, `setClimbLength`, `resetWeek`, `catchUp`, `trackProgress`, plus the old move/add/remove). The tab redraws through a tab-local counter (`state.js`, `edit()`), because localStorage is not reactive.

## Decisions

- Removed accessories: the "Tomorrow" label, the long goal descriptions on the page (they are in the fold), and the second line of small print under the tiles; the one-line key under the strip stays because the bars need a name.
- Kept from the old tab: compact one-line rows, no small print on rows, the Add button in each day header.
- Bike kind uses the indoor bike icon (`SCHEDULE_TYPE.bike`, tested).
- Texts follow the writing rules (plain verbs, sentence case, no arrows or middle dots). A test scans the generated planner sentences.

## Checks

`node --test tests/schedule-*.test.mjs`; `node scripts/e2e-schedule.mjs` (variants full, no-hevy, short-history, no-activities, bare, no-summary at 390, 320, 1280 px: no sideways scroll also at 200% text, 44 px controls, one-line rows, axe with folds open, no console errors; behaviour: length picker and focus, goal, mark done, skip and restore, add, move, remove, reset, strip jump, a plan saved by the old app, the whole page by keyboard, forced colors).

## Open issues

- `Button` has `min-height: 36px`; local rules (`.menu .act`, `.row > .tick`) raise it to 44 px. The shared button should do it for fine pointers too.
- After Move the sheet closes and focus returns to the old "More" button, which is gone; focus lands on the page. The destination day could take focus.
- The `#demo-hevy` preview is not ported (see strength.md).
