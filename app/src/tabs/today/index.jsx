// The Today tab: how ready am I (the field), what is on today, the week so far, and 14 days of HRV and resting heart rate.
// Reads `summary` (see docs/DATA.md); every part may be null and the tab still draws something calm.
import { lazy, Suspense } from "preact/compat";
import { Board } from "../../components/Board.jsx";
import { Button } from "../../components/Button.jsx";
import { Card } from "../../components/Card.jsx";
import { DayPicker } from "../../components/DayPicker.jsx";
import { Body, Field } from "../../components/Field.jsx";
import { Skeleton } from "../../components/Skeleton.jsx";
import { chartMarks } from "../../lib/chart-marks.js";
import { localToday, relDay } from "../../lib/util.js";
import { goTab } from "../../services/motion.js";
import { plan as planSignal } from "../../state/plan.js";
import { data, day } from "../../state/store.js";
import { DayRows } from "./DayRows.jsx";
import { MonthlyEntry } from "./Monthly.jsx";
import { hasReadings, pickDay, readings, todaysPlan, trendSeries, verdictView, weekBoard, weekLine, workoutRow, workoutsFor } from "./model.js";
import { TodaySkeleton } from "./Skeleton.jsx";
import { Verdict } from "./Verdict.jsx";
import s from "./Today.module.css";

const TrendCharts = lazy(() => import("./TrendCharts.jsx"));

export function TodayTab() {
  const d = data.value;
  if (!d) return <TodaySkeleton />;
  const sum = d.summary || null;
  const { recDays, dates, viewDay, rec } = pickDay(d, day.value);
  const ready = hasReadings(rec);
  const verdict = verdictView(rec);
  const facts = readings(rec);
  const today = localToday();
  const work = viewDay ? workoutsFor(d.activities, viewDay) : { today: [], latest: null };
  const plan = viewDay && (viewDay === today || viewDay === dates[dates.length - 1]) ? todaysPlan(planSignal.value, ready ? verdict.level : "unknown") : null;
  const stats = sum?.activities?.stats;
  const rows = work.today.map((a) => workoutRow(a, stats));
  const latest = work.latest && !plan?.items.length ? workoutRow(work.latest, stats, { withDate: true }) : null;
  const week = weekBoard(d.activities, planSignal.value, today);
  const trend = trendSeries(recDays, viewDay);
  const hasTrend = trend.hrv.count >= 2 || trend.rhr.count >= 2;
  const pick = { dates, value: viewDay, onChange: (x) => { day.value = x; } };

  return (
    <>
      <Field>
        {ready ? <Verdict verdict={verdict} facts={facts} {...pick} /> : (
          <div class={s.none}>
            {dates.length > 1 && <DayPicker {...pick} />}
            <h2>Not enough data yet</h2>
            <p>There are no recovery readings for this day. Sync your watch in the Garmin Connect app, then press refresh.</p>
          </div>
        )}
      </Field>
      <Body cols>
        <div>
          {viewDay && (
            <Card title={plan ? "Today" : rows.length ? "Workouts" : "Rest day"} head={plan ? <Button onClick={() => goTab("schedule")}>Open schedule</Button> : <span class="muted small">{relDay(viewDay)}</span>}>
              <DayRows rows={rows} plan={plan} latest={latest} />
            </Card>
          )}
          {week && <Card title="This week" head={<span class="muted small">{weekLine(sum?.activities)}</span>}><Board label="This week, minutes per day" days={week} /></Card>}
        </div>
        <div>
          {hasTrend && (
            <Card title="Last 14 days">
              <Suspense fallback={<Skeleton h="230px" r="12px" />}><TrendCharts trend={trend} facts={facts} hrvAvg={rec?.hrv?.avg_3night ?? null} marks={chartMarks(d, trend.dates)} /></Suspense>
            </Card>
          )}
          <MonthlyEntry monthly={sum?.monthly} />
        </div>
      </Body>
    </>
  );
}
