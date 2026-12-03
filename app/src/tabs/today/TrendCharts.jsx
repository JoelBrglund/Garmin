// The 14-day trends: nightly HRV and resting heart rate, each with the person's usual range as a shaded band.
// Loaded on demand (it carries uPlot). The shared Chart has no band, so this is a Today-local wrapper around the
// same uPlot options (buildOptions) with two extra hidden-line series and a uPlot "band" between them.
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { buildOptions } from "../../components/Chart.jsx";
import { fmtDay, num } from "../../lib/util.js";
import { bandText } from "./model.js";
import s from "./TrendCharts.module.css";

const seconds = (iso) => Date.parse(`${iso}T12:00:00Z`) / 1000;
const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function TrendChart({ title, label, dates, series, unit, color }) {
  const host = useRef(null);
  const [readout, setReadout] = useState("");
  const xs = useMemo(() => dates.map(seconds), [dates]);
  const band = bandText(series, unit);
  const hasBand = series.lo.some((v) => v !== null) && series.hi.some((v) => v !== null);

  useEffect(() => {
    const el = host.current;
    const width = Math.max(200, el.clientWidth), height = 170;
    const opts = buildOptions({ width, height, series: [{ label: title, color }, { label: "Lowest usual", color: "--axis" }, { label: "Highest usual", color: "--axis" }] });
    opts.axes[0].values = (_u, splits) => splits.map((v) => new Date(v * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }));
    opts.series[1].points = { show: true, size: 7, width: 2, fill: token("--bg") || "#000", stroke: token(color) };
    for (const i of [2, 3]) { opts.series[i].width = 1; opts.series[i].dash = [4, 4]; opts.series[i].show = hasBand; }
    if (hasBand) opts.bands = [{ series: [3, 2], fill: token("--accent-wash") }];
    opts.hooks = { setCursor: [(u) => {
      const i = u.cursor.idx;
      setReadout(i == null || series.values[i] === null ? "" : `${fmtDay(dates[i])}: ${num(series.values[i])} ${unit}`);
    }] };
    const u = new uPlot(opts, [xs, series.values, series.lo, series.hi], el);
    const ro = new ResizeObserver(() => u.setSize({ width: Math.max(200, el.clientWidth), height }));
    ro.observe(el);
    return () => { ro.disconnect(); u.destroy(); };
  }, [xs, series, dates, unit, color, title, hasBand]);

  return (
    <div class={s.block}>
      <h3>{title}</h3>
      {band && <p class={`${s.range} small muted`}>{band}</p>}
      <div ref={host} class={s.canvas} role="img" aria-label={label} />
      <p class={`${s.readout} small muted`} aria-hidden="true">{readout || " "}</p>
      <details class={s.numbers}>
        <summary>Show numbers</summary>
        <div class="table-wrap">
          <table>
            <caption class="sr-only">{label}</caption>
            <thead><tr><th scope="col">Day</th><th scope="col">{title} ({unit})</th><th scope="col">Usual range ({unit})</th></tr></thead>
            <tbody>{[...dates.keys()].reverse().map((i) => (
              <tr key={dates[i]}><th scope="row">{fmtDay(dates[i])}</th><td>{num(series.values[i])}</td>
                <td>{series.lo[i] !== null && series.hi[i] !== null ? `${num(series.lo[i], 1)} to ${num(series.hi[i], 1)}` : "–"}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export default function TrendCharts({ trend }) {
  const { dates, hrv, rhr } = trend;
  return (
    <div class={s.grid}>
      {hrv.count >= 2 && <TrendChart title="HRV" label="HRV each night, last 14 days, with your usual range" dates={dates} series={hrv} unit="ms" color="--s1" />}
      {rhr.count >= 2 && <TrendChart title="Resting heart rate" label="Resting heart rate each day, last 14 days, with your usual range" dates={dates} series={rhr} unit="bpm" color="--s1" />}
    </div>
  );
}
