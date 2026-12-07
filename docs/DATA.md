# Data layer: what `data.json` / `data.enc` contains

The fetch pipeline writes one JSON file (encrypted into `dist-data/data.enc` by `fetch/encrypt.py`). It has two parts:

1. **Raw data** straight from Garmin (and Hevy): `days`, `activities`, `intraday`, `hevy`, `fitnessAge`, `hrZones` ... Nothing was removed, so charts, the schedule planner, its adherence check and the calendar sync keep reading the same fields as before.
2. **`summary`**, new: every number the dashboard shows that is worked out from the raw data. It is computed once, in Python, with tests, so the browser only renders. If the calculation fails, `summary` is `null` and the site can fall back (the error type, never any health data, is written to the workflow log).

Where it is computed: `fetch/summarize.py` (assembles the block, `summarise(data, today=None)`), `fetch/calc_recovery.py` (recovery facts), `fetch/verdict.py` (the verdict rule table), `fetch/calc_fitness.py` (VO2 max, efficiency, load focus, aerobic status), `fetch/calc_strength.py` (Hevy linking, gym load, 1RM, gym status), `fetch/calc_config.py` (all thresholds), `fetch/calc_util.py` (helpers). `fetch/fetch_garmin.py` calls `make_summary()` after merging the days.

## Conventions

- **Units are SI**: metres, seconds, kg, m/s, bpm, ms. The browser converts to km/mi, min/km, lb.  `pace_s_per_km`, `pace_100m_s` are seconds.
- **Dates** are `YYYY-MM-DD` in the owner's time zone. Weeks start on Monday (`week_start`).
- **Missing = `null`.** Never `NaN`, never an exception. A tile with `null` value simply has nothing to show. Lists are `[]` when empty.
- Numbers are rounded for output (1 or 2 decimals, see each field). Compare statuses, not rounded numbers.
- Status words: `"below range"`, `"in range"`, `"above range"` (recovery facts); `"light"`, `"usual"`, `"heavy"` (load); `"up"`, `"flat"`, `"down"` (trend verdicts, "up" = better, also for resting HR and SWOLF where lower is better).
- "As of" day: the latest day that has data (`summary.as_of`), like the old `latestDate()`. `summary.today` is the local calendar day (week boundaries).

## `summary` top level

| key | what |
|---|---|
| `version` | schema version, `1`. Bumped only when a field changes meaning or disappears. |
| `as_of` | latest day with data (`null` if there are no days) |
| `today` | local calendar day the weekly tables are anchored to |
| `recovery` | recovery facts for `as_of` (see below), or `null` with no days |
| `recovery_days` | the same object for each of the last 30 days that have data, oldest first (for the Today day picker). The last entry equals `recovery` |
| `chart_marks` | `[{date, kind}]`, oldest first, for the last 90 day rows: days that get a small tick on the HRV and resting heart rate charts (see `chart_marks`). `[]` with no days or on error |
| `training` | aerobic (cardio) training status and load, for `as_of` |
| `fitness` | VO2 max, efficiency, swim, fitness age, weight |
| `activities` | per-activity numbers and weekly totals |
| `strength` | gym status, lifts, records (Hevy); `null` without Hevy data |
| `monthly` | last full calendar month against the one before (see `monthly`); an object with `reason` when it has fewer than 7 days of data |
| `errors` | `[]`, or `"section: ErrorType"` for each section that failed (that section is then `null`; `recovery_days` and `chart_marks` become `[]`) |

## `recovery` (one day)

Replaces the old 0-100 readiness score. Each part is a reading, its baseline and a status word.

```
date
hrv:        last_night            HRV of that night (ms, Garmin "last night average")
            avg_3night            mean of the nights in the last 3 day-rows (needs >= 2 nights)   nights_used: how many nights
            weekly_avg            Garmin's 7-day average (if sent)       garmin_status: Garmin's own word (BALANCED ...)
            baseline_low/high     the personal range; baseline_source "garmin" | "personal" | null
            baseline_mean         mean of the 42 earlier day-rows (null with < 14 readings)    baseline_days: readings used
            status                avg_3night against baseline_low..high
resting_hr: today                 resting heart rate of the day (bpm)
            baseline_mean / baseline_sd / baseline_low / baseline_high / baseline_days / diff
            status                today against low..high      ("above range" = higher than usual = worse)
sleep:      score, quality        sleep score (0-100) and Garmin's word for the night ending that day
            duration_s, need_s, duration_pct_of_need
            avg_score_3night      mean score of the last 3 nights (needs >= 2)
            score_status          < 60 below, >= 90 above, else in range (Garmin's bands)
            duration_status       slept / need: < 85 % below, >= 115 % above, else in range
            status                "below range" if either is below; "above range" if one is above and none below; else "in range"
load:       ratio                 recent training load against your usual (see below); 1.0 = a steady normal day-to-day
            status                ratio < 0.7 "light", > 1.2 "heavy", else "usual"
            recent_load, usual_daily_load
verdict:    rule, level, text     one line from the rule table
readiness:  score, level          0 to 100 for the Today ring (null when level is unknown); level = the verdict's level
```

Definitions:

- **HRV range.** Garmin's "balanced" range (`days[].hrv.low/high`) from that day, else from the newest of the previous 7 days that has one. Without one: mean +/- 1 population SD of the 42 earlier day-rows, with the SD never smaller than 5 % of the mean. The 42 earlier rows start at the day before, so they include the other two recent nights (this is how the old score did it).
- **Resting HR range.** Mean of the 30 earlier day-rows +/- 1 SD (SD at least 1 bpm). Needs 14 readings.
- **Load ratio** (`load.ratio`): workouts of the last 10 days, each fading with a 1.4-day half-life (`recent_load`), divided by the mean daily load of the last 28 days (`usual_daily_load`) times 2.54 (the faded total of steady daily training). Cardio counts at Garmin's load, lifting at the larger of Garmin's and the Hevy gym load (hard sets x 4). This is the old readiness "load" fraction `fr`. It differs from `training.load.ratio` (7 days against the 4-week weekly average, cardio only), which feeds the aerobic status. Needs >= 14 day-rows.
- Baselines need history: with fewer readings than required the baseline fields and `status` are `null` but the reading is still given.

### Readiness score (`calc_recovery.readiness`, constants `RS` in `calc_config.py`, tests in `tests/test_readiness.py`)

Built from the same four facts as the verdict, up to 25 points each. Each fact gets a position from 0 to 1 against its range: past the good edge 1; inside the range 1 down to 0.7 at the bad edge; outside it 0.7 down to 0 one range-width further. HRV: 3-night average against its range (higher is better). Resting heart rate: today against its range (lower is better). Sleep: the mean of the sleep score (60 to 90) and slept share of need (85 to 115 %) positions, whichever exist. Load: ratio against 0.7 to 1.2 (lower is better). Score = sum x 25, scaled up to four facts when some are missing; fewer than 2 known facts gives `null`. The score is then clamped into the verdict level's band (easy 0 to 39, steady 40 to 69, go 70 to 100), so the ring never contradicts the sentence. `unknown` gives `null`. Also given per day in `recovery_days`.

### Verdict rules (`fetch/verdict.py`, first match wins, one test per rule in `tests/test_verdict.py`)

Facts: hrv, rhr = resting HR, sleep (statuses above), load. "bad" = hrv below range / rhr above range / sleep below range. Fewer than 2 known facts: rule `not_enough_data`, level `unknown`, "Not enough recovery data yet."

| # | rule id | when | level | text |
|---|---|---|---|---|
| 1 | `hrv_rhr` | hrv below and rhr above | easy | HRV is below your range and resting heart rate is up. Take it easy. |
| 2 | `hrv_sleep` | hrv below and sleep below | easy | HRV is below your range and you slept poorly. Take it easy. |
| 3 | `rhr_sleep` | rhr above and sleep below | easy | Resting heart rate is up and you slept poorly. Take it easy. |
| 4 | `hrv_load` | hrv below and load heavy | easy | HRV is below your range after heavy training. Take it easy. |
| 5 | `hrv` | hrv below | steady | HRV is below your range. Keep today lighter than planned. |
| 6 | `rhr` | rhr above | steady | Resting heart rate is higher than usual. Keep today controlled. |
| 7 | `sleep` | sleep below | steady | You slept poorly. Keep today controlled. |
| 8 | `load_heavy` | load heavy | steady | Recent training was heavier than usual. Do not add more. |
| 9 | `fresh` | load light, hrv in/above, rhr not above, sleep not below | go | You are recovered and training was light. Good day for a hard session. |
| 10 | `normal` | otherwise | go | Recovery looks normal. Train as planned. |

Levels: `go` train as planned, `steady` keep it controlled, `easy` take it easy, `unknown`.

## `chart_marks` (`fetch/calc_marks.py`, constants `CM` in `calc_config.py`)

Days that carry a tick on the HRV and resting heart rate charts. One entry per kind per day, so a day can have two. Only the last 90 day rows are looked at (the longest chart range).

- `hard`: the day's own training load (cardio at Garmin's load, lifting at the gym load, as in `load.ratio`) is at least 2 times your usual daily load (the mean of the 28 days before it). Needs 28 earlier day rows and a usual load above 0.
- `poor_sleep`: the night ending that day was under 75 % of the sleep need, or its score was under 60. Stricter than `sleep.status` on purpose: a night at 80 % of need is "below range" there but would mark a third of all days.

On the fixture this marks 14 of the last 90 days (about 1 in 6). To mark fewer, raise `hardTimes` or lower `poorSleepPct`. Tests: `tests/test_chart_marks.py`.

## `sleep_consistency` (`fetch/calc_sleep.py`, constants `SC` in `calc_config.py`)

How much bedtime and wake time move from night to night, as of the newest day with data. Uses `days[].sleep.start` and `.end` (Garmin "local" timestamps: read as UTC to get the wall clock).

```
as_of
nights:   [{date, bed, wake}]   last 30 days, oldest first; minutes since local midnight. A bedtime before 12:00 counts as after
                                midnight (bed 1470 = 00:30), so 23:00 to 00:30 is 90 minutes apart. Nights without both times are left out
last_14, last_30: {nights (count), bed_spread, wake_spread (SD in whole minutes), bed_median, wake_median (minutes, bed can pass 1440),
                   level, reason}
```
`level` comes from the bedtime spread: under 30 min `steady`, 30 to 60 `mixed`, over 60 `irregular`. A window with fewer than 7 nights has every number and `level` null and `reason` "Needs 7 nights with sleep times.". Tests: `tests/test_sleep_consistency.py`.

## `training` (aerobic status, cardio only; old `trainingStatus`)

```
as_of
status:  key (none | overreaching | detraining | recovery | unproductive | peaking | productive | maintaining)
         label, tone ("" | good | warning | critical), reason (plain-English sentence), fitness_trend (up|flat|down|null),
         workouts_28d, signals: [{key, label, weight, verdict (up|flat|down), detail}]   keys: swimVo2, swolf, rhr, hrv, runVo2
load:    ratio            cardio load of the last 7 days / (cardio load of 28 days / 4)
         cardio_7d, cardio_weekly_avg_28d        cardio only
         total_7d, total_weekly_avg_28d          every activity incl. lifting (Garmin's acute / chronic style)
focus_28d: total, parts: [{key low|high|anaerobic, label, load, share (0-1), usual_low, usual_high, position below|within|above}]
cardio_load_by_type_28d: { activity type: load }   largest first, cardio only
```

## `fitness`

```
vo2_run:        value (ml/kg/min, median of last 42 days, 1 dp) | as_of | stale (value older than 42 days) | trend {now, before, diff, verdict} | points[]
vo2_swim:       same, plus pool_m (the pool the value is for; swims are only compared within a pool). A trend index, not a true VO2 max
run_efficiency: value (metres per heartbeat, 3 dp) | as_of | stale | trend | points[]
   points[]:    {date, value, line, long_run, pool_m, activity_id, distance_m, speed_mps, avg_hr}
                value = this session; line = median of the last 3 (run) / 5 (swim, per pool) sessions, the chart line.
                vo2_swim.points holds all pools, oldest first. All history is included: the UI filters by its range.
last_swim:      {date, activity_id, pace_100m_s, swolf, distance_m} | null
fitness_age:    {fitness_age, actual_age, years_younger, previous, vigorous_days_per_week, vigorous_minutes_per_week, resting_hr, bmi, bmi_target} | null
weight:         {latest_kg, date, change_30d_kg, change_90d_kg, readings} | null     (change = latest minus the oldest reading within that many days)
```

## `activities`

```
stats: { "<activityId>": {kind (strength|swim|run|ride|other), time_s (swims: whole session), distance_m, avg_hr,
         pace_s_per_km (not swim / ride), speed_kmh (ride), swim_pace_100m_s, swolf, load, aerobic_effect,
         hevy: null | {workout_id, exercises, hard_sets, volume_kg, gym_load}} }
this_week, last_week (Monday to Sunday), last_28_days (today - 27 .. today):
         {workouts, seconds, distance_m, load, by_type: {type: {workouts, seconds, distance_m, load}}}
weeks:   53 entries, oldest first, each {week_start, ...same fields}    (training load, hours and workouts per week)
```
`seconds` uses `time_s` (swims count rests). `load` is Garmin's `activityTrainingLoad` summed over all activities.

## `monthly` (`fetch/calc_monthly.py`)

The calendar month before `summary.today` (not `as_of`, so a late sync on the 1st still names the right month) against the month before that. The year boundary works (January shows December against November).

```
month: "YYYY-MM" | label: "November" | days_in_month | days_with_data (days with any reading)
reason: null, or "Fewer than 7 days with data" (then nothing below is present)
readings[]:  {key, label, unit, value, previous, delta, direction, better}
   workouts, time (s), load            totals over the month; better null (no judgement on load)
   sleep (s), sleep_score, hrv (ms), rhr (bpm)   averages over days that have a value; better true, true, true, false
   vo2_run, vo2_swim, run_efficiency (m/beat), weight (kg)   the last reading dated inside the month (smoothed `line` for the first three), against the last reading on or before the end of the previous month; only present when the month has a reading; weight better null
   direction: "up" | "down" | "flat" (change smaller than the tolerance in calc_monthly.py), null when either value is missing
   better: true if a rise is good, false if a fall is good, null for no judgement. The browser colours the change from direction and better
sports[]:    top 3 {type, workouts}
best_week:   {week_start (Monday), load, workouts} | null   the week with the most load, counting only activities inside the month
```

Fitness age is left out: Garmin gives only the current value and the one before, so there is no month-end history. With no data at all in the previous month every `previous`, `delta` and `direction` is null. The browser shows it in a sheet (docs/tabs/today.md).

## `strength` (null without Hevy)

```
gym_status: key, label, tone, reason, fitness_trend, ratio, load_7d, weekly_avg_28d, sessions_28d,
            signals [{key lifts|volume, label, weight, verdict, detail}], lifts [{name, e1rm_now_kg, e1rm_before_kg}]
this_week:  {sessions, hard_sets, volume_kg}
freshness:  [{key push|pull|legs|core, label, days_since, fresh}]          for as_of
muscle_sets_28d: {groups {push,pull,legs,core}, muscles {muscle: weighted hard sets}}   totals over 28 days (divide by 4 for per week)
lifts:      [{key, name, points [{date, e1rm_kg, kg, reps}]}]   best estimated 1RM per session, oldest first
records:    [{name, date, kg, reps, e1rm_kg}]                    newest 8 personal records
after_lifting: [{label, unit, lower_is_better, enough_data, n_after, n_other, mean_after, mean_other, diff_pct, better, min_n}]
workouts:   [{id, date, title, activity_id (the linked Garmin session or null), exercises, hard_sets, volume_kg, gym_load}]  newest first
events:     [{date, load, activity_id, workout_id}]   every lifting session (Garmin ones plus Hevy-only ones), oldest first
```
`1RM` = kg x (1 + reps / 30) from sets of 12 reps or fewer. Hard sets exclude warm-ups. Linking Hevy to Garmin: overlap in time within 45 minutes (as before). The raw `hevy` block is still in the data for the exercise-by-exercise detail sheet.

## What stays in the browser

The schedule planner, adherence, calendar sync and schedule state, display formatting and units, chart drawing, range selection (30 days ... 1 year), range-dependent tile text (averages, "since 12 Oct"). Those read the raw `days` / `activities` as before.

## Old browser code that the summary makes redundant

`analysis.js`: `vo2Points`, `vo2Summary`, `runEfficiency`, `loadFocus`, `trainingStatus` (+ its helpers `loadSummary`, `addFitnessSignals`, `fitnessTrend`, `classifyStatus`), `readiness`. `hevy.js`: `linkHevy`, `hevyStats`, `hevyLoad`, `effLoad`, `strengthEvents`, `loadEvents`, `liftHistory`, `recentPRs`, `freshness`, `gymStatus`, `strengthSwimLink`, `muscleSets`, `groupSets`. `util.js`: `weekly`, `baseline`/`vsBaseline` for the Today tiles, `statsFor`/`swimPaceStat`/`runPaceStat` numbers in `views/activities.js` (formatting stays). `views/fitness.js`: `vo2Series` smoothing, `effSeries`, `weeklyLoadData`, `loadByActivity`/`loadFocusRows` sums, fitness age gap, weight tile maths. `views/today.js`: the readiness card, `wk()` weekly sums. `today-copy.js`: `readinessAction`, `planLine` use the score (see open issues).
**Planner:** `schedule.js` now reads `recovery.verdict.level` (`easy` takes the place of low readiness) and `training.load` / `training.status.key` from the summary (`planInputs()`). Nothing in the browser computes readiness or training status any more.

## Differences from the old browser numbers

- **No composite score.** `readiness()` (0-100 score, ring, weights, labels, sub-scores) and the 0-100 "Recent training" part are gone. The facts behind them are kept and re-expressed as readings + status words. Not ported on purpose.
- Resting HR baseline is the mean of the 30 earlier day-rows (same as the Today tile `baseline(..., 30)`), the old score used 42. The HRV baseline stays 42 rows, the sleep average and load fraction are identical to the old ones (golden-tested).
- HRV status uses Garmin's own range when it exists, the old score never did.
- Text such as `reason` and `detail` is produced by Python with the same wording; numbers inside are formatted with the browser's rules (en-GB, halves round up).
- Swim and run points no longer carry the preformatted `tip` text (it depended on the unit system); use `distance_m`, `speed_mps`, `avg_hr`.
- Everything else (VO2 max with calibration, efficiency, load focus, training status and signals, Hevy linking, gym status, 1RM history, records, freshness, day-after comparisons, weekly sums) matches the old JS to floating point precision on the synthetic fixture (`tests/test_summarize_golden.py`, 3 reference days).

## Tests and robustness

- `tests/test_summarize_golden.py` compares Python with `tests/fixtures/golden_js.json`, a frozen file that was generated once from the old browser code on `tests/fixtures/data.json` (the old JS and its generator were removed in the cleanup; they are in git history). Do not regenerate it; if the fixture changes on purpose, update the expected numbers by hand after checking them.
- `tests/test_summarize.py`: hand-built recovery cases, and fixture variants from `tools/ui/make_fixture.py --variant NAME` (`no-weight`, `no-swims`, `no-running`, `short-history`, `missing-hrv-sleep`, `no-hevy`, `no-heart-rate`, `no-activities`, `no-days`, `bare`), a random-damage test, JSON safety (`allow_nan=False`), no mutation of the input, one failing section not stopping the rest, and the pipeline hook (`summary: null` plus a type-only log line when the summary fails).
- `tests/test_verdict.py`: one test per verdict rule.
