# Training tab (`app/src/tabs/training/`)

Question the tab answers: what have I done, and am I getting fitter? Data: `summary` (docs/DATA.md) plus the raw `activities`, `days` and `hevy`. Checks: `app/scripts/e2e-training.mjs`, `app/tests/training-model.test.mjs`, `app/tests/training-log.test.mjs`.

## Order and why

1. **At a glance** (the one memorable element). The status word (`summary.training.status`, with its dot), the reason exactly as Python wrote it, and "2 of 5 signals improving, 2 steady, 1 slipping". The status carries the word "Estimate" because the app works it out itself. Under it one filled tile per fitness figure with a sparkline: running VO2 max and swim VO2 max (each tagged "Estimate"), running efficiency, swim pace (with SWOLF), weekly load, fitness age, weight. A tile exists only with data (0 to 7). Trends are words: "Up 2.5 on the previous 4 weeks" with a green or amber dot, "Steady against the previous 4 weeks". A tile opens its fold and scrolls to it (`openFold`).
2. **Activities**: filter chips with counts, this week and last 4 weeks, hours per week (bars, follows the filter), then the log by week. The newest 4 weeks are open, older weeks sit in the fold "Show older weeks". A row is the badge, name, day and time, sport and place, and up to four numbers per sport (see below). A row opens the shared `Sheet`.
3. **Load**: last 7 days and weekly average (all sports, with the cardio part named), the cardio load ratio on a bar with its usual range (0.8 to 1.5), load by activity type (stack bar, activity colours), load focus (three bars with the usual range as a band and two ticks), a fold with the weekly load chart (open on the first visit) and a fold with the signals behind the status.
4. **Trends**: range chips (30 days, 90 days, 6 months, 1 year) drive every chart below. Folds: running VO2 max and swim VO2 max (each tagged "Estimate"), running efficiency, swim pace, SWOLF, fitness age, weight. Charts draw only when their fold is open (`WhenOpen`), so closed folds cost nothing and canvases get their real width.

## Decisions

- **Numbers per sport** (`keyStats` in `log-model.js`): run (and any activity with a distance) distance, time, pace, heart rate; ride distance, time, speed, heart rate; swim distance, time, pace per 100 m, SWOLF (heart rate when there is no SWOLF); strength with Hevy time, exercises, hard sets, volume; Garmin-only strength time, sets, reps, heart rate; everything else time, heart rate, load, aerobic effect. Swim pace carries its unit in the label ("Pace /100 m") so the numeral stays short. Values come from `summary.activities.stats`; without a summary `statsOf` works the same numbers out from the raw activity, so the log never depends on the summary.
- **Row layout**: badge and title on the first line, the numbers on a full-width grid under both (`auto-fit`, 4.5 rem columns). The old log row overflowed at 200 % text; the grid wraps to fewer columns instead, and all text uses `overflow-wrap: anywhere`. CSS Modules remove the class-name collision of the old design. Both are checked in e2e.
- **Glance grid without holes** (`Glance.module.css`): columns follow the width of the card through container queries (1 below 340 px, 2 to 559, 3 to 799, 4 from 800), and the last tile spans the rest of its row (odd count in 2 columns; `3n+1` and `3n+2` in 3; `4n+1`, `4n+2` and `4n+3` in 4). Tests: a CSS rule test and a span simulation (`training-log.test.mjs`), and a geometry check in e2e that removes tiles from 7 down to 1 at 320, 390, 800 and 1280 px.
- **Sparklines** (`spark.js`, `Spark.jsx`): percent geometry stretched over the tile, the end dot is a normal element placed in percent. One series colour (`--s1`); meaning is carried by the trend word and its dot, not by line colour. Swim pace is drawn as speed so faster is higher.
- **Charts** (`TChart.jsx`, local, same contract as the shared `Chart`: `aria-label`, focusable "Show numbers" table, text readout of the hovered point). Dots for single sessions (`--muted`) with the smoothed line (`--s1`) from `fitness.*.points[].line`; a pool with under 3 swims in view is dropped when another pool has enough; pace and SWOLF axes run downwards so up always means better; a legend appears when a chart has two lines. The figure beside a VO2 fold title is the 6-week median from the summary and can differ from the last chart point.
- **Range anchor**: charts end on `summary.as_of` (the latest day with data), not on the calendar day.
- **Weekly hours and load** use `summary.activities.weeks` (by sport through `by_type`) with a raw fallback. This week and last 4 weeks tiles are summed from the raw rows so they always agree with the log.
- **Reason and signal texts** are shown as written by `fetch/`.
- **No explanations on the page** (cut 2026-12-03): the "How this is worked out" fold (`How.jsx`, `copy.js`) and the notes under the load ratio, the weekly load chart and each fitness fold are gone. Warnings about thin data stay (the swim VO2 max note, "No range yet", empty-range messages).
- Removed accessory: the end-of-bar value label on the hours chart (it sat on the neighbouring bar; the readout and table carry the number).

## Edge cases (all in `e2e-training.mjs`, widths 390, 320, 1280)

`no-swims` (5 tiles, no swim folds), `no-weight` (6), `no-running` and `short-history` (fewer tiles, no trend), `no-activities` ("No activities yet" and no tiles from activities), `bare` (summary without enough data: "No status" with its reason, no empty-zero tile, empty hours chart message), `no-summary` (summary null: log, hours chart, swim pace and weight tiles still work; no verdict, load or VO2). A fold with no points in the chosen range says "No runs in the last 30 days." Nothing prints NaN or undefined (checked on every variant).

## Needs from shared parts (not changed)

- `Chart.jsx` still lacks dots, bars, flipped axes and legends (`TChart.jsx` is the local stand-in; `Today` and `Recovery` have their own copies too: worth one shared chart).
- At 200 % text the tab bar labels squeeze (`Trainin`, `Recove`). That is the shell, not this tab.
- `util.metric()` throws when no data is loaded; the app always has data, but unit tests must call `useData` first.
