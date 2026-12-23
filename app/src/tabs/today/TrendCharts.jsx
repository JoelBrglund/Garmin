// HRV and resting heart rate over 14 days, each with the person's usual range as a band. Loaded on demand (the Chart carries uPlot).
import { Chart } from "../../components/Chart.jsx";
import { Metric } from "../../components/Metric.jsx";
import { num } from "../../lib/util.js";
import { bandText } from "./model.js";

function Trend({ title, value, extra, label, dates, series, unit, status, marks }) {
  const last = series.values[series.values.length - 1];
  return (
    <Metric title={title} value={value ?? last ?? "–"} unit={value === undefined && last === null ? "" : unit} note={[status, extra, extra ? bandText(series, "").trim() : bandText(series, unit)].filter(Boolean).join(", ")}>
      <Chart label={label} dates={dates} unit={unit} height={150} endLabel="dot" marks={marks} series={[{ label: value === undefined ? title : "Each night", values: series.values, color: "--text" }]} band={{ lows: series.lo, highs: series.hi }} />
    </Metric>
  );
}

export default function TrendCharts({ trend, facts, marks, hrvAvg }) {
  const { dates, hrv, rhr } = trend;
  const status = (kind) => facts.find((f) => f.kind === kind)?.status;
  const night = hrv.values[hrv.values.length - 1];
  const head = hrvAvg === null ? { title: "HRV, last night" } : { title: "HRV, 3-night average", value: num(hrvAvg, Number.isInteger(hrvAvg) ? 0 : 1), extra: night === null ? "" : `last night ${num(night)}` }; // the same number as beside the dial
  return (
    <>
      {hrv.count >= 2 && <Trend {...head} label="HRV each night, last 14 days, with your usual range" dates={dates} series={hrv} unit="ms" status={status("hrv")} marks={marks} />}
      {rhr.count >= 2 && <Trend title="Resting heart rate" label="Resting heart rate each day, last 14 days, with your usual range" dates={dates} series={rhr} unit="bpm" status={status("rhr")} marks={marks} />}
    </>
  );
}
