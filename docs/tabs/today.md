# Today tab (rebuild)

Code: `app/src/tabs/today/`. Data: `summary` (docs/DATA.md). Checks: `app/scripts/e2e-today.mjs`, `app/tests/today-model.test.mjs`.

## What it shows (top to bottom)

1. **Day picker** (previous or next day, from `summary.recovery_days`; falls back to days with data when the summary is missing).
2. **Verdict hero** (raised card): a "Readiness" label, a ring (`components/Ring.jsx`, SVG arc) with the 0 to 100 score from `recovery.readiness.score` as a big Barlow numeral and the level word (Go, Steady, Easy) small beneath it. The arc is in the level colour (Go green, Steady amber, Easy orange) on a thin neutral track and sweeps once per page open unless motion is reduced. Then the sentence from `recovery.verdict.text` and a "See recovery" button. The score is clamped into the verdict level's band in Python, so ring and sentence agree. This is the one memorable element. A missing score or unknown verdict gives "Not enough data" at a smaller size, without a ring. The ring is `role="img"`, named like "Readiness 78 out of 100, go".
3. **Readings**: HRV (3-night average, last night as a second line), resting heart rate, sleep (hours, score, need), training load ratio. Each has a big numeral and unit, a status word with a dot, a thin range track and the range as plain text (your own range, not an explanation of it). The track is a fixed scale (`TRACK` in `model.js`): the user's own range always sits at 28 to 72 percent, and the dot is the reading's position, clamped to the ends. The readings have no ring or score of their own; the only ring is the hero's.
4. **Today's plan** (raised card, tappable, opens Schedule): sessions from `buildSchedule` as the old Today tab did. Only shown for today or the newest day with data. The line under it follows the verdict level.
5. **Workouts** of the selected day, or on a rest day the latest earlier workout. **This week** against last week (table, from `summary.activities`, no caption under it).
6. **Last 14 days**: nightly HRV and resting heart rate with the usual range as a shaded band and dashed edges, plus "Show numbers" tables, and chart marks (ticks for poor sleep, dots for hard sessions, from `summary.chart_marks`, with a key and a "Notes" column). Loaded on demand (carries uPlot).

7. **Monthly summary** (days 1 to 3 of a month only, `Monthly.jsx`, `lib/monthly.js`, data `summary.monthly`): a "November summary" button under the day picker, and a bottom sheet "November in numbers" that also opens by itself once. Tiles: workouts (training time as a note), training load, sleep (score as a note), HRV, resting heart rate, plus running VO2 max, swim fitness, running efficiency and weight when the month has them. Each has the change from the month before in words; green or amber only where `better` is set (rising load or weight has no colour). Quiet lines: best week, top sports, and "24 of 31 days with data" under 90 percent. Nothing shows when `monthly` is null or has a `reason`, when the summary is not about the month that just ended, or after day 3.
   - Seen state: localStorage key `monthly-seen` holds the last month key shown. It is written when the sheet opens, so a reload does not reopen it. Storage errors count as "not seen" and never throw. Only Today mounting with data opens it, not refresh polling (same month key, already seen) and not the lock screen.
   - Testing the date: unit tests pass the date to `monthlyDue(todayISO, seenKey, monthly)`; `scripts/e2e-monthly.mjs` fakes the browser clock with `page.clock.setFixedTime` (2 Dec shows November, 10 Dec shows nothing). The other e2e scripts pre-set `monthly-seen` to `2026-11` because their frozen clock is also 2 Dec.

Explanation text was cut on 2026-12-03 (the "How this is worked out" fold and the week caption). Wide layout (from 1100 px): hero and plan on the left, readings on the right, week and workouts below, trends full width. Readings use a container query: two across, four across when their box is 640 px or wider.

## Decisions

- Raw readings with baselines, as the owner decided. The verdict is the data layer's, not recomputed in the browser.
- Colour meaning: green = inside the usual range, amber = the unfavourable side (HRV below, resting HR above, sleep below, load heavy), grey = unusual but not a warning (HRV above, resting HR below, sleep above, load light). The status word is always written, so colour is never the only signal.
- HRV leads with the 3-night average because the status and the dot judge that number; last night is the second line. With only one night it leads with last night and is judged against the range locally (`rangeStatus`).
- The sleep band is 85 to 115 percent of the need, the load band 0.7 to 1.2 (same numbers as `fetch/calc_config.py`; constants in `model.js`).
- Removed accessory: the small "Verdict" label above the word (the sentence says what it is).
- Rejected: a ring or bar per reading (the one hero ring was brought back on 2026-12-07) (reads as a score), a card around every reading (the card kit), a full-width trend chart per metric (two side by side use the space better).

## Components (all Today-local)

`Hero`, `Readings` (+ `RangeTrack`), `PlanCard`, `Workouts`, `Week`, `TrendCharts` (+ `TrendChart`), `model.js` (pure). Shared components used as they are: `Card`, `DayPicker`, `Button`, `StatusDot`, `ActivityTile`. `TrendCharts` lays out two shared `Chart`s with their range band.

CSP: dynamic widths and positions use `style={{ left, width }}`, set through the DOM API (as `Meter` does). No inline style attributes in markup, no inline scripts.

## Text rules applied

Sentence case, plain verbs, no exclamation marks, no middle-dot chains (commas and separate lines), no arrows on links ("Open schedule", "See recovery"), no "not just X but Y". Status words: Below range, In range, Above range, Light, Usual, Heavy. `today-copy.js`: `planLine(level, ...)` now takes the verdict level (go, steady, easy) instead of a 0-100 score; `readinessAction` was removed (nothing uses it). The verdict sentences come from `fetch/verdict.py` and are shown as written.

## Edge cases (all in e2e-today.mjs)

`no-summary` (summary deleted) and `bare`: calm "Not enough data yet" card, no readings. `short-history`: readings without a range say "No range yet. It needs about two weeks of readings." `missing-hrv-sleep`: dashes and "No reading for this night." / "No sleep recorded."; the chart shows isolated points. `no-activities`: "Rest day", no week table. `no-weight`, `no-hevy`, `no-heart-rate`: Today does not use them and renders normally. `no-days`: the Today tab handles it, but the shell crashes first (see open issues).

## Open issues

- `shell/App.jsx` `Notices` calls `latestDate()`, which throws when `data.days` is empty (`no-days` variant). Fix in the shell, not here.
- `scripts/fixture.mjs` and `tools/ui/make_fixture.py` write no `summary`; `e2e-today.mjs` attaches it with `fetch/summarize.py`. The shared fixture should do the same.
- The planner still uses the stub `readiness()` (score null), so it never thins an easy day by itself; the plan card line does follow the verdict.
- `Button` has `min-height` 36 px; the hero button sets 44 px locally.
