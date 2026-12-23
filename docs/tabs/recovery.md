# Recovery tab (`app/src/tabs/recovery/`)

Question the tab answers: how well did I recover, and what is my body doing? Everything on it depends on one selected night (day picker, `summary.recovery_days`, newest by default). Charts end on that night.

## Order and why

1. **Header** (`recoveryHead`): "Last night" (or which night) and "23:07 to 07:23".
2. **The field:** time asleep as the largest number, "Score 78, fair." with Garmin's sentence, and the night as one bar split into its stages with time and share under it (`Night.jsx`). Below it the last 14 nights as bars from bedtime to wake time with score and date (`NightStrip.jsx`): white = the picked night, amber = score below the usual range. One tab stop; arrows, Home and End move. The bars are narrower than 44 px so that all 14 fit; the day buttons and swiping pick a night too.
3. **Heart:** HRV and resting heart rate, each with its number, one line (status, second fact, usual range) and a chart. One range button (30, 60, 90 days) for both.
4. **Overnight:** sleep need, average heart rate, breathing, times awake, more HRV facts, and the score's parts in a fold.
5. **Sleep over time** (14, 30, 90 days): score line and stacked stage hours.
6. **Sleep consistency** (14, 30 nights): the level word, how much bedtime and wake time vary, usual times, and two charts. From `summary.sleep_consistency` (DATA.md); it ends on the newest night, not the picked one. Under 7 nights: "Needs 7 nights with sleep times."

From 1180 px the page part has two columns.

## Decisions

- **Chart marks** on the HRV and resting heart rate charts: small neutral ticks (poor sleep) and dots (hard session) in a strip along the bottom of the plot, a key under the chart, the day's notes in the hover line and a "Notes" column in "Show numbers". Days come from `summary.chart_marks` (rules and thresholds in DATA.md); `lib/chart-marks.js` maps them to the chart's dates. The chart reserves a free strip at the bottom of the plot so marks never sit on the line.
- **No 0-100 score for HRV or resting HR.** The status word and the usual range are written in one line (`hrvNote`, `rhrNote`); the band in the chart shows it.
- **HRV status is based on the 3-night average** (that is what `summary` compares with the range). With fewer than 2 nights the single night is used and the title is just "HRV".
- **Chart bands.** HRV uses Garmin's range of each night (`days[].hrv.low/high`), falling back to the selected night's range. Resting HR has no per-day range in the data, so its band is the selected night's range drawn flat.
- **One body-chart range** (30/60/90) drives both the HRV and resting HR charts, so the two never disagree. The sleep trend has its own (14/30/90).
- **Stress is left out** of "What makes up the score" (the owner does not want stress shown). Skin temperature and SpO2 are not in the raw data (the fetcher does not download them; the old Sleep tab did not show them either), so there is nothing to show.
- Stage colours are `--st-deep`, `--st-light`, `--st-rem`, `--st-awake`, with their own values on the field.

## Text rules

Plain verbs, sentence case, no exclamation marks, no middle dots, no arrows, no vague "-ing" tails. The page does not explain terms or methods (the "How these are worked out" fold, the lead paragraphs under the HRV and resting heart rate titles, the chart keys and the stage-share note were cut on 2026-12-03). A test (`recovery-model.test.mjs`) checks the generated sentences for banned punctuation. Garmin's own words (quality, labels) pass through `humanize`.

## Edge cases (all checked in `scripts/e2e-recovery.mjs`)

- `summary` null: the tab falls back to raw `days` for the picker and readings; ranges are then missing and say "needs 4 weeks of data for a range"
- No data at all (`bare`): one calm empty message.
- Night without sleep: the field shows a short note; HRV and resting HR still show.
- No HRV for the night: dashes and "No reading for this night"
- Short history (under 28 days): the reading shows without a band unless Garmin sent a range.
- Stacked chart: a night missing any stage is a gap, not a partial bar.
- A chart with no readings in the window shows a one-line message instead of an empty canvas.

## Checks

`node --test tests/recovery-model.test.mjs` (pure logic), `node scripts/e2e-recovery.mjs` (fixture variants `full`, `short-history`, `missing-hrv-sleep`, `bare` at 390, 320 and 1280 px: sideways scroll, 44 px targets, type size, axe with every fold open, console and CSP errors, 200 % text, forced colors, picker, ranges, "Show numbers"). Needs `PYTHON=` with the repo fetch code importable and `npm run build` first.
