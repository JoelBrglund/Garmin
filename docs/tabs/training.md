# Training tab (`app/src/tabs/training/`)

Question the tab answers: what have I done, and am I getting fitter? Data: `summary` (docs/DATA.md) plus the raw `activities`, `days` and `hevy`. Checks: `app/scripts/e2e-training.mjs`, `app/tests/training-model.test.mjs`, `app/tests/training-log.test.mjs`.

## Order and why

1. **The answer** (`Answer.jsx`, the one raised block and the one big moment): the status word with its dot and the reason as Python wrote it, "2 of 5 signals improving, 2 steady, 1 slipping" (the word "Estimate" appears once here), and a poster number in Barlow: the cardio load ratio from `summary.training.load.ratio` ("0.84 x usual") with one word from `readiness()` in `model.js`: under 0.8 Ready, 0.8 to 1.5 Building (green), above 1.5 Overdoing it (amber). Either half is left out when its data is missing.
1b. **At a glance**: Running VO2 max and Weekly load are two large filled tiles side by side (stacked under 340 px), each with a sparkline. The other figures are a plain list of rows with the label left and the value right (swim VO2 max, running efficiency, swim pace with SWOLF and last swim date, fitness age, weight). Notes stay under the label. A figure exists only with data (0 to 7); a lone large tile spans the row. Trends are words ("Up 2.5 on the previous 4 weeks") with a green or amber dot. Every tile and row opens its fold (`openFold`).
2. **Activities**: filter chips with counts, this week and last 4 weeks, the fold "Hours per week" (closed; bars follow the filter), then the log. Each week is a `<details>` block: week label, a row of its sport icons, and the line "8 workouts, 8h 24m, 20.87 km, load 574". This week is open the first time, older weeks closed (open state is kept in `folds` as `tr-wk-<monday>`). The newest 4 weeks are blocks in the card, older ones sit in the fold "Show older weeks". A row is the badge, name, day and time, sport and place, and up to four numbers per sport (see below). A row opens the shared `Sheet`.
3. **Load**: last 7 days and weekly average (all sports, with the cardio part named), the cardio load ratio on a bar with its usual range (0.8 to 1.5), folds for load by activity type, load focus and the weekly load chart (all closed) and a fold with the signals behind the status.
4. **Trends**: range chips (30 days, 90 days, 6 months, 1 year) drive every chart below. Folds: running VO2 max and swim VO2 max, running efficiency, swim pace, SWOLF, fitness age, weight. Charts draw only when their fold is open (`WhenOpen`), so closed folds cost nothing and canvases get their real width.

## Decisions

- **Numbers per sport** (`keyStats` in `log-model.js`): run (and any activity with a distance) distance, time, pace, heart rate; ride distance, time, speed, heart rate; swim distance, time, pace per 100 m, SWOLF (heart rate when there is no SWOLF); strength with Hevy time, exercises, hard sets, volume; Garmin-only strength time, sets, reps, heart rate; everything else time, heart rate, load, aerobic effect. Swim pace carries its unit in the label ("Pace /100 m") so the numeral stays short. Values come from `summary.activities.stats`; without a summary `statsOf` works the same numbers out from the raw activity, so the log never depends on the summary.
- **Row layout**: badge and title on the first line, the numbers on a full-width grid under both (`auto-fit`, 4.5 rem columns). The old log row overflowed at 200 % text; the grid wraps to fewer columns instead, and all text uses `overflow-wrap: anywhere`. CSS Modules remove the class-name collision of the old design. Both are checked in e2e.
- **Glance grid without holes** (`Glance.module.css`): columns follow the width of the card through container queries (1 below 340 px, 2 to 559, 3 to 799, 4 from 800), and the last tile spans the rest of its row (odd count in 2 columns; `3n+1` and `3n+2` in 3; `4n+1`, `4n+2` and `4n+3` in 4). Tests: a CSS rule test and a span simulation (`training-log.test.mjs`), and a geometry check in e2e that removes tiles from 7 down to 1 at 320, 390, 800 and 1280 px.
- **Sparklines** (`spark.js`, `Spark.jsx`): percent geometry stretched over the tile, the end dot is a normal element placed in percent. One series colour (`--s1`); meaning is carried by the trend word and its dot, not by line colour. Swim pace is drawn as speed so faster is higher.
- **Charts** (shared `components/Chart.jsx`: `aria-label`, focusable "Show numbers" table, text readout of the hovered point). Dots for single sessions (`--muted`) with the smoothed line (`--s1`) from `fitness.*.points[].line`; a pool with under 3 swims in view is dropped when another pool has enough; pace and SWOLF axes run downwards so up always means better; a legend appears when a chart has two lines. The figure beside a VO2 fold title is the 6-week median from the summary and can differ from the last chart point (a note says so).
- **Range anchor**: charts end on `summary.as_of` (the latest day with data), not on the calendar day.
- **Weekly hours and load** use `summary.activities.weeks` (by sport through `by_type`) with a raw fallback. This week and last 4 weeks tiles are summed from the raw rows so they always agree with the log.
- **Reason and signal texts** are shown as written by `fetch/`.
- **No explanations on the page** (cut 2026-12-03): the "How this is worked out" fold (`How.jsx`, `copy.js`) and the notes under the load ratio, the weekly load chart and each fitness fold are gone. Warnings about thin data stay (the swim VO2 max note, "No range yet", empty-range messages).
- Removed accessory: the end-of-bar value label on the hours chart (it sat on the neighbouring bar; the readout and table carry the number).

## Edge cases (all in `e2e-training.mjs`, widths 390, 320, 1280)

`no-swims` (5 tiles, no swim folds), `no-weight` (6), `no-running` and `short-history` (fewer tiles, no trend), `no-activities` ("No activities yet" and no tiles from activities), `bare` (summary without enough data: "No status" with its reason, no empty-zero tile, empty hours chart message), `no-summary` (summary null: log, hours chart, swim pace and weight tiles still work; no verdict, load or VO2). A fold with no points in the chosen range says "No runs in the last 30 days." Nothing prints NaN or undefined (checked on every variant).

## Needs from shared parts (not changed)

- At 200 % text the tab bar labels squeeze (`Trainin`, `Recove`). That is the shell, not this tab.
- `util.metric()` throws when no data is loaded; the app always has data, but unit tests must call `useData` first.

## Page height

Default state at 390 px is about 3460 px (7860 before the week blocks). `e2e-training.mjs` asserts under 3500.
