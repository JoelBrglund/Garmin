// The Recovery tab: how did I sleep and what is my body doing? The field holds the picked night; under it HRV, resting heart rate, sleep
// over time, sleep consistency and the overnight details. Everything depends on the picked night.
// Pure logic and every data-dependent sentence live in model.js (tested); this file only lays them out.
import { useMemo } from "preact/hooks";
import { Card } from "../../components/Card.jsx";
import { Chart } from "../../components/Chart.jsx";
import { DayPicker } from "../../components/DayPicker.jsx";
import { Body, Field } from "../../components/Field.jsx";
import { Fold } from "../../components/Fold.jsx";
import { Metric } from "../../components/Metric.jsx";
import { Rows } from "../../components/Rows.jsx";
import { Segmented } from "../../components/Segmented.jsx";
import { Status } from "../../components/StatusDot.jsx";
import { chartMarks } from "../../lib/chart-marks.js";
import { dur, humanize, num } from "../../lib/util.js";
import { data } from "../../state/store.js";
import { Night } from "./Night.jsx";
import { NightStrip } from "./NightStrip.jsx";
import { bodyRange, recNight, rhythmRange, sleepRange } from "./state.js";
import {
  clockMin, consistencyModel, FACTOR_LABELS, hrvNote, hrvSeries, nightDates, nightModel, pickNight, RANGES_BODY, RANGES_RHYTHM, RANGES_SLEEP, rhrNote, rhrSeries, sleepTrend, stripNights,
} from "./model.js";
import s from "./Recovery.module.css";

const band = (x) => (x.lows ? { lows: x.lows, highs: x.highs } : null);

function BodySection({ m }) {
  const { hrv: h, rhr: r } = m, range = bodyRange.value;
  const hrv = useMemo(() => hrvSeries(data.value, m.date, range, h.low !== null ? h : null), [data.value, m.date, range, h.low, h.high]);
  const rhr = useMemo(() => rhrSeries(data.value, m.date, range, r.low !== null ? r : null), [data.value, m.date, range, r.low, r.high]);
  const marks = useMemo(() => chartMarks(data.value, hrv.dates), [data.value, hrv.dates]);
  return (
    <Card title="Heart">
      <div class={s.range}><Segmented label="Heart chart range" options={RANGES_BODY} value={range} onChange={(v) => { bodyRange.value = v; }} /></div>
      <Metric title={h.focusIsAvg ? `HRV, ${h.nights >= 2 ? h.nights : 3}-night average` : "HRV"} value={h.focus === null ? "–" : num(h.focus, Number.isInteger(h.focus) ? 0 : 1)} unit={h.focus !== null ? "ms" : ""} note={hrvNote(h)}>
        <Chart label={`HRV by night, last ${range} days${h.low !== null ? ", with your usual range shaded" : ""}`} dates={hrv.dates} unit="ms" height={160} endLabel="dot"
          series={[{ label: "HRV", values: hrv.values, color: "--text" }]} band={band(hrv)} marks={marks} />
      </Metric>
      <Metric title="Resting heart rate" value={r.today === null ? "–" : num(r.today)} unit={r.today !== null ? "bpm" : ""} note={rhrNote(r)}>
        <Chart label={`Resting heart rate by day, last ${range} days${r.low !== null ? ", with your usual range shaded" : ""}`} dates={rhr.dates} unit="bpm" height={160} endLabel="dot"
          series={[{ label: "Resting HR", values: rhr.values, color: "--text" }]} band={band(rhr)} marks={marks} />
      </Metric>
    </Card>
  );
}

function TrendSection({ m }) {
  const range = sleepRange.value;
  const t = useMemo(() => sleepTrend(data.value, m.date, range), [data.value, m.date, range]);
  const hrs = (v) => dur(v * 3600);
  return (
    <Card title="Sleep over time">
      <Segmented label="Sleep trend range" options={RANGES_SLEEP} value={range} onChange={(v) => { sleepRange.value = v; }} />
      {t.nights > 0 && <p class="note">Average over {t.nights} {t.nights === 1 ? "night" : "nights"}: {t.avgScore !== null ? `score ${num(t.avgScore)}, ` : ""}{dur(t.avgAsleepS)} asleep.</p>}
      <h3 class={s.chartTitle}>Sleep score</h3>
      <Chart label={`Sleep score by night, last ${range} days`} dates={t.dates} yMax={100} height={160} series={[{ label: "Score", values: t.score, color: "--text" }]} />
      <h3 class={s.chartTitle}>Hours in each stage</h3>
      <Chart label={`Sleep stages by night, last ${range} days`} dates={t.dates} kind="stack" series={t.stages} axisFmt={(v) => `${v}h`} tableCols={t.stages.map((st) => ({ label: st.label, values: st.values, format: hrs }))} />
    </Card>
  );
}

const clockH = (h) => clockMin(h * 60);

function RhythmSection() {
  const range = rhythmRange.value;
  const c = useMemo(() => consistencyModel(data.value, range), [data.value, range]);
  if (!c) return null;
  const chart = (title, values) => (
    <>
      <h3 class={s.chartTitle}>{title}</h3>
      <Chart label={`${title} by night, last ${range} days`} dates={c.dates} fmt={clockH} axisFmt={clockH} yIncrs={[0.5, 1, 2]} height={150} series={[{ label: title, values, color: "--text" }]} />
    </>
  );
  return (
    <Card title="Sleep consistency" head={c.ok && <span class="muted small">{c.word[0]}</span>}>
      <Segmented label="Sleep consistency range" options={RANGES_RHYTHM} value={range} onChange={(v) => { rhythmRange.value = v; }} />
      {c.ok ? (
        <>
          <p class="note">{c.headline}. {c.wakeLine}.</p>
          <Rows items={[{ label: "Usual bedtime", value: c.bedMedian }, { label: "Usual wake time", value: c.wakeMedian }]} />
          {chart("Bedtime", c.bed)}
          {chart("Wake time", c.wake)}
        </>
      ) : <p class="empty">{c.reason}</p>}
    </Card>
  );
}

function Overnight({ m }) {
  const sl = m.sleep, h = m.hrv;
  const rows = [
    { label: "Sleep need", value: sl.need !== null ? `${dur(sl.need)}${sl.pctOfNeed !== null ? `, ${num(sl.pctOfNeed)}% met` : ""}` : null },
    { label: "Average heart rate", value: sl.avgHR !== null ? `${num(sl.avgHR)} bpm` : null },
    { label: "Breaths a minute", value: sl.resp ? `${num(sl.resp.avg, 1)}${sl.resp.min !== null && sl.resp.max !== null ? ` (${num(sl.resp.min)} to ${num(sl.resp.max)})` : ""}` : null },
    { label: "Times awake", value: sl.awakeCount !== null ? num(sl.awakeCount) : null },
    { label: "Highest 5-minute HRV", value: h.high5 !== null ? `${num(h.high5)} ms` : null },
    { label: "HRV, 7-night average", value: h.weekly !== null ? `${num(h.weekly)} ms` : null },
    { label: "Garmin's HRV label", value: h.garmin ? humanize(h.garmin) : null },
  ].filter((x) => x.value);
  const factors = sl.factors.filter((f) => FACTOR_LABELS[f.key] && (f.quality || f.value !== null));
  if (!rows.length && !factors.length) return null;
  return (
    <Card title="Overnight">
      <Rows items={rows} />
      {factors.length > 0 && (
        <Fold id="rec-score" title="What makes up the score">
          <Rows items={factors.map((f) => ({ label: FACTOR_LABELS[f.key], value: <>{f.value !== null && `${num(f.value)}% `}<Status value={f.quality} /></> }))} />
        </Fold>
      )}
    </Card>
  );
}

export function RecoveryTab() {
  const d = data.value;
  const dates = nightDates(d);
  const date = pickNight(dates, recNight.value);
  const m = useMemo(() => nightModel(d, date), [d, date]);
  const pick = (v) => { recNight.value = v; };
  if (!m || m.empty) {
    return (
      <Field>
        {dates.length > 1 && <DayPicker dates={dates} value={date} onChange={pick} />}
        <p class={s.none}>No recovery data yet. Sleep, HRV and resting heart rate appear here after your watch syncs with Garmin Connect.</p>
      </Field>
    );
  }
  const nights = stripNights(d, dates);
  return (
    <>
      <Field>
        {m.sleep.has ? <Night sleep={m.sleep} /> : <p class={s.none}>No sleep was recorded for this night. Wear your watch to bed to see it here.</p>}
        <div class={s.stripHead}><DayPicker atEnd dates={dates} value={date} onChange={pick}><h2>Last {nights.length} nights</h2></DayPicker></div>
        <NightStrip nights={nights} value={date} onChange={pick} />
      </Field>
      <Body cols>
        <div><BodySection m={m} /><Overnight m={m} /></div>
        <div><TrendSection m={m} /><RhythmSection /></div>
      </Body>
    </>
  );
}
