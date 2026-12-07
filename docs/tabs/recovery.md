# Recovery tab (`app/src/tabs/recovery/`)

Question the tab answers: how well did I recover, and what is my body doing? Everything on it depends on one selected night (day picker, `summary.recovery_days`, newest by default). Charts end on that night.

## Order and why

0. **Night strip** (`NightStrip.jsx`, above the day picker): the last 14 nights as buttons, each with the sleep score as a Barlow numeral over a column, coloured by `recovery_days[].sleep.status` (green in range, amber below, grey above, a flat stub with a dash when there is no score). The picked night has a raised cell and an underlined date. Same `recNight` signal as the picker. Each button is 44 px wide and 76 px tall with the name "Tue 1 Dec, sleep score 78, in range" and `aria-pressed`; one tab stop, arrows, Home and End select and focus the neighbour. The strip scrolls sideways when it does not fit and keeps the picked night in view. No 7 or 30 day average: the summary only has the 3-night one.
1. **Last night** (the one memorable element): time asleep as a very large Barlow Condensed numeral on the only raised card, with the stage bar directly under it (it sweeps in once, only without reduced motion). Then score with Garmin's quality word, sleep need, share of need met, and Garmin's feedback sentence (`sleepNote` from `lib/today-copy.js`). Below it the four stage rows (time, share of time in bed, thin bar).
2. **Heart rate variability**: the poster moment. The 3-night average is the one large numeral (`Hero`) with the range indicator beside it (it wraps under the numeral on narrow screens). Under it the status word and one quiet sentence against the range, ending in "Last night N ms.". Then a 30/60/90 day line chart with the range shaded, the latest value labelled, and chart marks.
3. **Resting heart rate**: same structure, with the average and the +/- difference.
4. **Sleep trend**: 14/30/90 day range, average line, score line, stacked stage hours.
5. **Sleep consistency**: 14/30 night range (its own signal, `rhythmRange`), the level word with a status dot (steady, mixed, irregular), "Bedtime varies by N min" and a muted "Wake time varies by N min", median bedtime and median wake time as Barlow numerals, then a bedtime chart and a wake time chart (clock times on the y axis, later is higher, "Show numbers" tables). All numbers come from `summary.sleep_consistency` (see DATA.md); it ends on the newest night, not the picked one. Under 7 nights with times it shows one line, "Needs 7 nights with sleep times." The section is hidden when the summary has no block. Chart values are hours; `Chart` got a `yIncrs` prop for half-hour ticks.
6. **Details** in folds: overnight body signals (average heart rate, breathing, times awake), more on HRV, what makes up the score.

On screens from 1000 px, HRV and resting heart rate sit side by side, and the two trend charts sit side by side.

## Decisions

- **Chart marks** on the HRV and resting heart rate charts: small neutral ticks (poor sleep) and dots (hard session) in a strip along the bottom of the plot, a key under the chart, the day's notes in the hover line and a "Notes" column in "Show numbers". Days come from `summary.chart_marks` (rules and thresholds in DATA.md); `lib/chart-marks.js` maps them to the chart's dates. The chart reserves a free strip at the bottom of the plot so marks never sit on the line.
- **No 0-100 score for HRV or resting HR.** The range indicator shows where the reading sits in the person's own range: the range fills the middle half of the bar, the dot is the reading (`rangeScale`). The status word and a sentence say the same in text. Colour is never the only signal.
- **HRV status is based on the 3-night average** (that is what `summary` compares with the range). With fewer than 2 nights the single night is used and the text says "Last night's reading".
- **Chart bands.** HRV uses Garmin's range of each night (`days[].hrv.low/high`), falling back to the selected night's range. Resting HR has no per-day range in the data, so its band is the selected night's range drawn flat.
- **One body-chart range** (30/60/90) drives both the HRV and resting HR charts, so the two never disagree. The sleep trend has its own (14/30/90).
- **Stress is left out** of "What makes up the score" (the owner does not want stress shown). Skin temperature and SpO2 are not in the raw data (the fetcher does not download them; the old Sleep tab did not show them either), so there is nothing to show.
- Stage colours are `--s1..--s4` (deep, light, REM, awake), as in the old Sleep tab. HRV line `--s1`, resting HR `--s2`. No new colours.

## Components (all local)

| file | what |
|---|---|
| `index.jsx` | `RecoveryTab` and the section components; layout only |
| `model.js` | pure logic and every data-dependent sentence: `nightDates`, `nightModel`, `rangeScale`, `hrvSeries`, `rhrSeries`, `sleepTrend`, `consistencyModel`, `clockMin`, `hrvCopy`, `rhrCopy`, `statusWord` |
| `Night.jsx` | the hero card (`BigDuration`, stage bar, figures) |
| `RangeBar.jsx` | the range indicator (`role="img"` with a full sentence as its name) |
| (shared `components/Chart.jsx`) | shaded band, direct label on the latest value, dots for isolated readings, stacked bars; `aria-label` and a "Show numbers" table (the table scroller is a focusable labelled region) |
| `state.js` | tab-local signals: selected night, the three ranges |

Shared components used unchanged: `Card`, `SectionTitle`, `DayPicker`, `Segmented`, `Fold`, `Rows`, `Tile`/`Tiles`, `Status`/`StatusDot`, and `Chart`.

## Text rules

Plain verbs, sentence case, no exclamation marks, no middle dots, no arrows, no vague "-ing" tails. The page does not explain terms or methods (the "How these are worked out" fold, the lead paragraphs under the HRV and resting heart rate titles, the chart keys and the stage-share note were cut on 2026-12-03). A test (`recovery-model.test.mjs`) checks the generated sentences for banned punctuation. Garmin's own words (quality, labels) pass through `humanize`.

## Edge cases (all checked in `scripts/e2e-recovery.mjs`)

- `summary` null: the tab falls back to raw `days` for the picker and readings; ranges are then missing and say "Needs 4 weeks of data for a range."
- No data at all (`bare`): one calm empty message.
- Night without sleep: the hero is replaced by a short note; HRV and resting HR still show.
- No HRV for the night: dashes and "No HRV reading for this night."
- Short history (under 28 days): the reading shows without a band unless Garmin sent a range.
- Stacked chart: a night missing any stage is a gap, not a partial bar.
- A chart with no readings in the window shows a one-line message instead of an empty canvas.

## Checks

`node --test tests/recovery-model.test.mjs` (pure logic), `node scripts/e2e-recovery.mjs` (fixture variants `full`, `short-history`, `missing-hrv-sleep`, `bare` at 390, 320 and 1280 px: sideways scroll, 44 px targets, type size, axe with every fold open, console and CSP errors, 200 % text, forced colors, picker, ranges, "Show numbers"). Needs `PYTHON=` with the repo fetch code importable and `npm run build` first.
