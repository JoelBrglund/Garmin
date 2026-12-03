// Chart: a uPlot line chart in a Preact component, with an accessible name and a "Show numbers" table.
//
//   <Chart label="Resting heart rate, last 30 days" dates={["2026-11-01", ...]} unit="bpm"
//          series={[{ label: "Resting HR", values: [52, 51, ...], color: "--s1" }]} />
//
// dates are ISO days (the x axis is a time axis, in the user's day grid); values may contain null (gap). Colours are CSS
// tokens (--s1 ... --s4), read once from the page, so the chart follows the design tokens. The canvas is hidden from
// screen readers (the numbers table is the accessible form), the container has role="img" and the label.
// More chart kinds (bars, bands) are added here as the tabs need them; keep options in this one place.
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { fmtDay, num } from "../lib/util.js";
import s from "./Chart.module.css";

const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const seconds = (iso) => Date.parse(`${iso}T12:00:00Z`) / 1000;
const SYSTEM_FONT = "system-ui, -apple-system, sans-serif";

export function buildOptions({ width, height, series, color = token }) {
  const muted = color("--muted"), grid = color("--grid"), axis = color("--axis");
  return {
    width, height,
    legend: { show: false },
    cursor: { y: false, points: { size: 9, width: 2, stroke: () => color("--bg") || "#000" }, drag: { x: false, y: false } },
    scales: { x: { time: true } },
    axes: [
      { stroke: muted, grid: { show: false }, ticks: { stroke: axis, width: 1, size: 4 }, font: `12px ${SYSTEM_FONT}`, size: 28 },
      { stroke: muted, grid: { stroke: grid, width: 1 }, ticks: { show: false }, font: `12px ${SYSTEM_FONT}`, size: 40 },
    ],
    series: [{}, ...series.map((x) => ({ label: x.label, stroke: color(x.color || "--s1"), width: 2.5, spanGaps: false, points: { show: false }, fill: undefined }))],
  };
}

export function Chart({ label, dates, series, unit = "", digits = 0, height = 180, table = true }) {
  const host = useRef(null);
  const plot = useRef(null);
  const [readout, setReadout] = useState("");
  const xs = useMemo(() => dates.map(seconds), [dates]);

  useEffect(() => {
    const el = host.current;
    const width = Math.max(200, el.clientWidth);
    const opts = buildOptions({ width, height, series });
    opts.hooks = { setCursor: [(u) => {
      const i = u.cursor.idx;
      setReadout(i == null ? "" : `${fmtDay(dates[i])}: ${series.map((x) => `${x.label} ${num(x.values[i], digits)}${unit ? ` ${unit}` : ""}`).join(", ")}`);
    }] };
    const u = new uPlot(opts, [xs, ...series.map((x) => x.values)], el);
    plot.current = u;
    const ro = new ResizeObserver(() => u.setSize({ width: Math.max(200, el.clientWidth), height }));
    ro.observe(el);
    return () => { ro.disconnect(); u.destroy(); plot.current = null; };
  }, [xs, series, height, unit, digits, dates]);

  return (
    <div class={s.chart}>
      <div ref={host} class={s.canvas} role="img" aria-label={label} />
      <p class={`${s.readout} small muted`} aria-hidden="true">{readout || " "}</p>
      {table && (
        <details class={s.numbers}>
          <summary>Show numbers</summary>
          <div class="table-wrap">
            <table>
              <caption class="sr-only">{label}</caption>
              <thead><tr><th scope="col">Day</th>{series.map((x) => <th scope="col" key={x.label}>{x.label}{unit ? ` (${unit})` : ""}</th>)}</tr></thead>
              <tbody>{[...dates.keys()].reverse().map((i) => <tr key={dates[i]}><th scope="row">{fmtDay(dates[i])}</th>{series.map((x) => <td key={x.label}>{num(x.values[i], digits)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
