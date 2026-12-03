// Training charts: a local uPlot wrapper (the shared Chart has no dots, bars, flipped axes or end labels yet).
// Same accessibility contract as the shared Chart: role="img" + aria-label on the canvas, a "Show numbers" table, a readout
// of the hovered point as text. Loaded on demand (it carries uPlot). Colours come from CSS tokens.
//
//   kind "line": series = [{ label, values, color, mode: "line" | "dots", connect }]   x = dates (ISO days)
//   kind "bars": series = [{ label, values, color }] with one bar per date (weeks)
// invert: a smaller number is better (pace, SWOLF), so the axis runs downwards and "up" always means "better".
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { buildOptions } from "../../components/Chart.jsx";
import { fmtDay, num } from "../../lib/util.js";
import s from "./TChart.module.css";

const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const DAY = 86400;

/** Seconds for each ISO date; two points on the same day are nudged apart so the x values stay strictly increasing. */
export function xValues(dates) {
  let prev = -Infinity;
  return dates.map((d) => { let x = Date.parse(`${d}T12:00:00Z`) / 1000; if (x <= prev) x = prev + 60; prev = x; return x; });
}
const lastIdx = (vals) => { for (let i = vals.length - 1; i >= 0; i--) if (isNum(vals[i])) return i; return -1; };
const dateAxis = (_u, splits) => splits.map((v) => new Date(v * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }));

function endLabel(u, i, value, text, color, above = true) {
  const r = uPlot.pxRatio, ctx = u.ctx;
  const x = u.valToPos(u.data[0][i], "x", true), y = u.valToPos(value, "y", true);
  ctx.save();
  ctx.font = `700 ${17 * r}px "Barlow Condensed", system-ui, sans-serif`;
  ctx.fillStyle = token("--text"); ctx.textAlign = "right";
  const top = y - 22 * r > u.bbox.top && above;
  ctx.textBaseline = top ? "bottom" : "top";
  ctx.fillText(text, Math.min(x + 4 * r, u.bbox.left + u.bbox.width), top ? y - 9 * r : y + 9 * r);
  ctx.restore();
  return { x, y, r, color };
}

function lineOptions({ width, height, series, invert, axisFmt, fmt, digits }) {
  const base = buildOptions({ width, height, series: [] });
  const main = Math.max(0, series.findIndex((x) => x.mode !== "dots"));
  const bg = token("--bg") || "#000";
  const uSeries = [{}, ...series.map((x) => {
    const stroke = token(x.color || "--s1");
    if (x.mode === "dots") return { label: x.label, stroke, width: 0, points: { show: true, size: 6, fill: stroke, stroke, width: 0 }, spanGaps: false };
    return { label: x.label, stroke, width: 2.5, spanGaps: !!x.connect, points: { show: false } };
  })];
  base.axes[0] = { ...base.axes[0], values: dateAxis };
  if (axisFmt) base.axes[1] = { ...base.axes[1], values: (_u, splits) => splits.map(axisFmt), size: 52 };
  return {
    ...base, series: uSeries, padding: [14, 14, 0, 0], cursor: { ...base.cursor, points: { show: false } },
    scales: { x: { time: true }, y: { dir: invert ? -1 : 1, range: (_u, min, max) => { const pad = Math.max((max - min) * 0.2, max === min ? Math.abs(max) * 0.02 || 1 : 0); return [min - pad, max + pad]; } } },
    hooks: { draw: [(u) => {
      const i = lastIdx(series[main].values);
      if (i < 0) return;
      const { x, y, r } = endLabel(u, i, series[main].values[i], fmt(series[main].values[i], digits), series[main].color);
      const ctx = u.ctx;
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, 5.5 * r, 0, Math.PI * 2); ctx.fillStyle = token(series[main].color || "--s1"); ctx.fill();
      ctx.lineWidth = 2 * r; ctx.strokeStyle = bg; ctx.stroke(); ctx.restore();
    }] },
  };
}

function barOptions({ width, height, series }) {
  const base = buildOptions({ width, height, series: [] });
  const fill = token(series[0].color || "--s1");
  base.axes[0] = { ...base.axes[0], values: dateAxis };
  return {
    ...base, padding: [14, 14, 0, 0], cursor: { ...base.cursor, points: { show: false } },
    series: [{}, { label: series[0].label, fill, stroke: fill, width: 0, points: { show: false }, paths: uPlot.paths.bars({ size: [0.62, 36], gap: 2 }) }],
    scales: { x: { time: true, range: (_u, min, max) => [min - 3.5 * DAY, max + 3.5 * DAY] }, y: { range: (_u, _min, max) => [0, max > 0 ? max * 1.2 : 1] } },
  };
}

export default function TChart({ kind = "line", label, dates, series, unit = "", digits = 0, fmt = num, axisFmt = null, height = 190, invert = false, empty = "No readings in this period." }) {
  const host = useRef(null);
  const [readout, setReadout] = useState("");
  const xs = useMemo(() => (kind === "bars" ? dates.map((d) => Date.parse(`${d}T12:00:00Z`) / 1000) : xValues(dates)), [kind, dates]);
  const hasData = series.some((x) => x.values.some((v) => isNum(v) && (kind !== "bars" || v > 0)));
  const cell = (x, i) => (isNum(x.values[i]) ? `${(x.format || fmt)(x.values[i], digits)}${unit && !x.format ? ` ${unit}` : ""}` : null);

  useEffect(() => {
    const el = host.current;
    if (!el || !hasData) return undefined;
    const width = Math.max(200, el.clientWidth);
    const opts = kind === "bars" ? barOptions({ width, height, series }) : lineOptions({ width, height, series, invert, axisFmt, fmt, digits });
    opts.hooks = { ...opts.hooks, setCursor: [(u) => {
      const i = u.cursor.idx;
      if (i == null) { setReadout(""); return; }
      const parts = series.map((x) => { const t = cell(x, i); return t ? `${series.length > 1 ? `${x.label} ` : ""}${t}` : null; }).filter(Boolean);
      setReadout(parts.length ? `${kind === "bars" ? "Week of " : ""}${fmtDay(dates[i])}: ${parts.join(", ")}` : "");
    }] };
    const u = new uPlot(opts, [xs, ...series.map((x) => x.values)], host.current);
    const ro = new ResizeObserver(() => u.setSize({ width: Math.max(200, el.clientWidth), height }));
    ro.observe(el);
    if (document.fonts?.ready) document.fonts.ready.then(() => { try { u.redraw(false); } catch { /* destroyed */ } });
    return () => { ro.disconnect(); u.destroy(); };
  }, [kind, xs, series, dates, height, digits, unit, invert, hasData]);

  if (!hasData) return <p class="empty">{empty}</p>;
  return (
    <div class={s.chart}>
      <div ref={host} class={s.canvas} role="img" aria-label={label} />
      {series.filter((x) => x.mode !== "dots").length > 1 && (
        <p class={`${s.legend} small`}>{series.filter((x) => x.mode !== "dots").map((x) => <span key={x.label}><i style={{ background: `var(${x.color})` }} />{x.label}</span>)}</p>
      )}
      <p class={`${s.readout} small muted`} aria-hidden="true">{readout || " "}</p>
      <details class={s.numbers}>
        <summary>Show numbers</summary>
        <div class="table-wrap" role="region" aria-label={`${label}, numbers`} tabIndex={0}>
          <table>
            <caption class="sr-only">{label}</caption>
            <thead><tr><th scope="col">{kind === "bars" ? "Week of" : "Day"}</th>{series.map((x) => <th scope="col" key={x.label}>{x.label}{unit && !x.format ? ` (${unit})` : ""}</th>)}</tr></thead>
            <tbody>{[...dates.keys()].reverse().map((i) => (
              <tr key={`${dates[i]}-${i}`}><th scope="row">{fmtDay(dates[i])}</th>{series.map((x) => <td key={x.label}>{isNum(x.values[i]) ? (x.format || fmt)(x.values[i], digits) : "–"}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
