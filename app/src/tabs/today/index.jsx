// The Today tab: the verdict, the raw readings behind it, today's plan, workouts, the week, and a 14-day trend.
// Reads `summary` (see docs/DATA.md); every part may be null and the tab still draws something calm.
import { lazy, Suspense } from "preact/compat";
import { Card } from "../../components/Card.jsx";
import { DayPicker } from "../../components/DayPicker.jsx";
import { fmtDay, hasDayData, localToday } from "../../lib/util.js";
import { data, day } from "../../state/store.js";
import { Skeleton } from "../../components/Skeleton.jsx";
import { Hero } from "./Hero.jsx";
import { MonthlyEntry } from "./Monthly.jsx";
import { PlanCard } from "./PlanCard.jsx";
import { Readings } from "./Readings.jsx";
import { TodaySkeleton } from "./Skeleton.jsx";
import { Week } from "./Week.jsx";
import { Workouts } from "./Workouts.jsx";
import { chartMarks } from "../../lib/chart-marks.js";
import { hasReadings, readings, todaysPlan, trendSeries, verdictView, weekIsEmpty, weekRows, workoutRow, workoutsFor } from "./model.js";
import s from "./Today.module.css";

const TrendCharts = lazy(() => import("./TrendCharts.jsx"));

export function TodayTab() {
  const d = data.value;
  if (!d) return <TodaySkeleton />;
  const sum = d.summary || null;
  const recDays = Array.isArray(sum?.recovery_days) ? sum.recovery_days : [];
  const dates = recDays.length ? recDays.map((r) => r.date) : (d.days || []).filter(hasDayData).map((x) => x.date);
  const viewDay = dates.includes(day.value) ? day.value : dates[dates.length - 1] || null;
  const rec = recDays.find((r) => r.date === viewDay) || (sum?.recovery && sum.recovery.date === viewDay ? sum.recovery : null);
  const ready = hasReadings(rec);
  const verdict = verdictView(rec);
  const latestDay = dates[dates.length - 1];
  const plan = viewDay && (viewDay === localToday() || viewDay === latestDay) ? todaysPlan(localToday(), ready ? verdict.level : "unknown") : null;
  const stats = sum?.activities?.stats;
  const work = viewDay ? workoutsFor(d.activities, viewDay) : { today: [], latest: null };
  const wrows = work.today.map((a) => workoutRow(a, stats));
  const latest = work.latest ? workoutRow(work.latest, stats, { withDate: true }) : null;
  const week = weekRows(sum?.activities);
  const trend = trendSeries(recDays, viewDay);
  const hasTrend = trend.hrv.count >= 2 || trend.rhr.count >= 2;

  return (
    <div class={s.page}>
      {dates.length > 0 && <div class={s.picker}><DayPicker dates={dates} value={viewDay} onChange={(x) => { day.value = x; }} /><MonthlyEntry monthly={sum?.monthly} /></div>}

      {ready ? <div class={s.hero}><Hero verdict={verdict} /></div> : (
        <div class={s.hero}>
          <Card raised>
            <h2>Not enough data yet</h2>
            <p class="note">There are no recovery readings to show for this day. Sync your watch in the Garmin Connect app, then press refresh.</p>
          </Card>
        </div>
      )}

      {ready && (
        <Card title="Readings" class={s.readings}>
          <Readings items={readings(rec)} />
        </Card>
      )}

      {plan && <div class={s.plan}><PlanCard plan={plan} /></div>}

      {viewDay && (
        <Card title={wrows.length ? "Workouts" : "Rest day"} class={s.workouts}>
          <p class="sr-only">{fmtDay(viewDay)}</p>
          <Workouts rows={wrows} latest={latest} />
        </Card>
      )}

      {week && !weekIsEmpty(sum.activities) && (
        <Card title="This week" class={s.week}>
          <Week rows={week} />
        </Card>
      )}

      {hasTrend && (
        <Card title="Last 14 days" class={s.trends}>
          <Suspense fallback={<Skeleton h="230px" r="12px" />}><TrendCharts trend={trend} marks={chartMarks(d, trend.dates)} /></Suspense>
        </Card>
      )}

    </div>
  );
}
