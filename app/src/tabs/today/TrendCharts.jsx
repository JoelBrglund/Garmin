// HRV and resting heart rate over 14 days, each with the person's usual range as a band. Loaded on demand (the Chart carries uPlot).
import { Chart } from "../../components/Chart.jsx";
import { Metric } from "../../components/Metric.jsx";
import { bandText } from "./model.js";

function Trend({ title, label, dates, series, unit, status, marks }) {
  const last = series.values[series.values.length - 1];
  return (
    <Metric title={title} value={last ?? "–"} unit={last === null ? "" : unit} note={[status, bandText(series, unit)].filter(Boolean).join(", ")}>
      <Chart label={label} dates={dates} unit={unit} height={150} endLabel="dot" marks={marks} series={[{ label: title, values: series.values, color: "--text" }]} band={{ lows: series.lo, highs: series.hi }} />
    </Metric>
  );
}

export default function TrendCharts({ trend, facts, marks }) {
  const { dates, hrv, rhr } = trend;
  const status = (kind) => facts.find((f) => f.kind === kind)?.status;
  return (
    <>
      {hrv.count >= 2 && <Trend title="HRV, last night" label="HRV each night, last 14 days, with your usual range" dates={dates} series={hrv} unit="ms" status={status("hrv")} marks={marks} />}
      {rhr.count >= 2 && <Trend title="Resting heart rate" label="Resting heart rate each day, last 14 days, with your usual range" dates={dates} series={rhr} unit="bpm" status={status("rhr")} marks={marks} />}
    </>
  );
}
