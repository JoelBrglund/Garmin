# Today tab (rebuild)

Code: `app/src/tabs/today/`. Data: `summary` (docs/DATA.md). Checks: `app/scripts/e2e-today.mjs`, `app/tests/today-model.test.mjs`.

## What it shows (top to bottom)

1. **Header** (`todayHead`): weekday, date ("Yesterday, 1 December" for the day before) and the field colour of the verdict.
2. **The field** (`Verdict.jsx`): the readiness dial with the 0 to 100 score, day buttons on both sides, and four facts in the corners: HRV (3-night average), resting heart rate, sleep, load (a word, not a ratio: Training shows another ratio, 7 days of cardio, and two numbers looked like a mistake). For an earlier day only the reason shows, not the advice. Each fact has its value and a status in words and opens Recovery or Training. Under it the verdict: its last sentence large ("Train as planned."), the reason small (`splitVerdict`). The dial is `role="img"`, named "Readiness 80 out of 100, go". Without readings: "Not enough data yet".
3. **Today** (`DayRows.jsx`): the day's workouts, then what is still planned (from `state/plan.js`), then one line of advice when the verdict asks for less. An earlier day shows its workouts, or "Rest day" with the latest workout.
4. **This week** (`weekBoard`, `Board.jsx`): Monday to Sunday, done and planned, with "4h 39m done, 8h 24m last week". A recorded climb replaces the planned one. Then **Last 14 days**: HRV and resting heart rate with the usual range as a band, chart marks and "Show numbers" (loaded on demand, carries uPlot).
5. **Monthly summary** (days 1 to 3 of a month only, `Monthly.jsx`, `lib/monthly.js`, data `summary.monthly`): a "November summary" row at the end, and a bottom sheet "November in numbers" that also opens by itself once. Tiles: workouts (training time as a note), training load, sleep (score as a note), HRV, resting heart rate, plus running VO2 max, swim fitness, running efficiency and weight when the month has them. Each has the change from the month before in words; green or amber only where `better` is set (rising load or weight has no colour). Quiet lines: best week, top sports, and "24 of 31 days with data" under 90 percent. Nothing shows when `monthly` is null or has a `reason`, when the summary is not about the month that just ended, or after day 3.
   - Seen state: localStorage key `monthly-seen` holds the last month key shown. It is written when the sheet opens, so a reload does not reopen it. Storage errors count as "not seen" and never throw. Only Today mounting with data opens it, not refresh polling (same month key, already seen) and not the lock screen.
   - Testing the date: unit tests pass the date to `monthlyDue(todayISO, seenKey, monthly)`; `scripts/e2e-monthly.mjs` fakes the browser clock with `page.clock.setFixedTime` (2 Dec shows November, 10 Dec shows nothing). The other e2e scripts pre-set `monthly-seen` to `2026-11` because their frozen clock is also 2 Dec.

From 1180 px the page part has two columns.

## Decisions

- The verdict and the score are the data layer's. The score is clamped into the verdict's zone in Python, so dial, colour and sentence always agree.
- Colour is never the only signal: the status word is always written. Amber (`statusLevel`) means the unfavourable side (HRV below, resting HR above, sleep below, load heavy); on the field it is bold text.
- HRV leads with the 3-night average because the status judges that number. With only one night it leads with last night and is judged against the range locally (`rangeStatus`).
- The load here is the short-term one (`recovery.load.ratio`). The large number on Training is the 7-day cardio load (`training.load.ratio`), so the two differ.

## Edge cases (all in e2e-today.mjs)

`no-summary` (summary deleted) and `bare`: calm "Not enough data yet" in the field, no facts. `short-history`: facts without a range have no status word `missing-hrv-sleep`: dashes and "No reading"; the chart shows isolated points. `no-activities`: only planned sessions on the board. `no-weight`, `no-hevy`, `no-heart-rate`: Today does not use them and renders normally. `no-days`: the tab shows the empty state.
