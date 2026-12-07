// The 14-day trends: nightly HRV and resting heart rate, each with the person's usual range as a shaded band.
// Layout only; the drawing is the shared Chart. Loaded on demand (the Chart carries uPlot).
import { Chart } from "../../components/Chart.jsx";
import { bandText } from "./model.js";
import s from "./TrendCharts.module.css";

function TrendChart({ title, label, dates, series, unit, color, marks }) {
  const band = bandText(series, unit);
  return (
    <div class={s.block}>
      <h3>{title}</h3>
      {band && <p class={`${s.range} small muted`}>{band}</p>}
      <Chart label={label} dates={dates} unit={unit} height={170} dots marks={marks}
        series={[{ label: title, values: series.values, color }]} band={{ lows: series.lo, highs: series.hi }} />
    </div>
  );
}

export default function TrendCharts({ trend, marks }) {
  const { dates, hrv, rhr } = trend;
  return (
    <div class={s.grid}>
      {hrv.count >= 2 && <TrendChart title="HRV" label="HRV each night, last 14 days, with your usual range" dates={dates} series={hrv} unit="ms" color="--s1" marks={marks} />}
      {rhr.count >= 2 && <TrendChart title="Resting heart rate" label="Resting heart rate each day, last 14 days, with your usual range" dates={dates} series={rhr} unit="bpm" color="--s1" marks={marks} />}
    </div>
  );
}
