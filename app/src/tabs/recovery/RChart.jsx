// Recovery charts: a local uPlot wrapper that adds what the shared Chart does not have yet: a shaded range band,
// a direct label on the latest value, isolated-point dots, and stacked bars. Same accessibility contract as Chart:
// role="img" + aria-label on the canvas host, a "Show numbers" table, a text readout for the hovered day.
// (When the shared Chart gains bands and stacks, this file can be deleted.)
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { buildOptions } from "../../components/Chart.jsx";
import { fmtDay, num } from "../../lib/util.js";
import { isolated, withAlpha } from "./model.js";
import s from "./RChart.module.css";

const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const seconds = (iso) => Date.parse(`${iso}T12:00:00Z`) / 1000;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

function lastIndex(values) { for (let i = values.length - 1; i >= 0; i--) if (isNum(values[i])) return i; return -1; }

function lineOptions({ width, height, line, band, digits, yMax, fmt }) {
  const base = buildOptions({ width, height, series: [] });
  const stroke = token(line.color || "--s1");
  const edge = token("--axis");
  const series = [{}, {
    label: line.label, stroke, width: 2.5, spanGaps: false,
    points: { show: true, size: 6, fill: stroke, stroke: token("--bg") || "#000", width: 2, filter: () => isolated(line.values) },
  }];
  const bands = [];
  if (band) {
    const edgeSeries = { stroke: edge, width: 1, dash: [3, 4], spanGaps: true, points: { show: false } };
    series.push({ ...edgeSeries, label: "Range low" }, { ...edgeSeries, label: "Range high" });
    bands.push({ series: [3, 2], fill: withAlpha(stroke, 0.16) });
  }
  const fontNum = `700 ${"__PX__"}px "Barlow Condensed", system-ui, sans-serif`;
  return {
    ...base, series, bands, padding: [10, 14, 0, 0],
    cursor: { ...base.cursor, points: { show: false } },
    scales: { x: { time: true }, y: { range: (u, min, max) => {
      const pad = Math.max((max - min) * 0.18, 1);
      return [yMax === 100 ? Math.max(0, min - pad) : min - pad, yMax ? Math.min(yMax, max + pad) : max + pad];
    } } },
    hooks: { draw: [(u) => {
      const i = lastIndex(line.values);
      if (i < 0) return;
      const r = uPlot.pxRatio, ctx = u.ctx;
      const x = u.valToPos(u.data[0][i], "x", true), y = u.valToPos(line.values[i], "y", true);
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, 5.5 * r, 0, Math.PI * 2);
      ctx.fillStyle = stroke; ctx.fill(); ctx.lineWidth = 2 * r; ctx.strokeStyle = token("--bg") || "#000"; ctx.stroke();
      ctx.font = fontNum.replace("__PX__", String(17 * r)); ctx.fillStyle = token("--text"); ctx.textAlign = "right";
      const above = y - 22 * r > u.bbox.top;
      ctx.textBaseline = above ? "bottom" : "top";
      ctx.fillText(fmt(line.values[i], digits), Math.min(x + 4 * r, u.bbox.left + u.bbox.width), above ? y - 9 * r : y + 9 * r);
      ctx.restore();
    }] },
  };
}

function stackOptions({ width, height, stages }) {
  const base = buildOptions({ width, height, series: [] });
  // Cumulative tops drawn from the highest to the lowest, so each stage covers the one above it.
  const order = [...stages].reverse();
  const series = [{}, ...order.map((st) => ({
    label: st.label, fill: token(st.color), stroke: token(st.color), width: 0, points: { show: false },
    paths: uPlot.paths.bars({ size: [0.72, 28], gap: 1 }),
  }))];
  base.axes[1] = { ...base.axes[1], values: (u, splits) => splits.map((v) => `${v}h`), incrs: [1, 2, 4], size: 40 };
  return {
    ...base, series, padding: [10, 14, 0, 0], cursor: { ...base.cursor, points: { show: false } },
    scales: { x: { time: true, range: (u, min, max) => [min - 43200, max + 43200] }, y: { range: (u, min, max) => [0, Math.max(8, Math.ceil(max))] } },
  };
}

/**
 * kind "line":  line = { label, values, color }, band = { lows, highs } | null
 * kind "stack": stages = [{ key, label, color, values }] in stacking order (bottom first), values in hours
 */
export function RChart({ kind = "line", label, dates, line, band = null, stages = [], unit = "", digits = 0, height = 190, yMax = 0, tableCols = null, fmt = num }) {
  const host = useRef(null);
  const [readout, setReadout] = useState("");
  const xs = useMemo(() => dates.map(seconds), [dates]);
  const cols = tableCols || (kind === "line" ? [{ label: line.label, values: line.values }] : stages.map((st) => ({ label: st.label, values: st.values })));
  const hasData = kind === "line" ? line.values.some(isNum) : stages.some((st) => st.values.some(isNum));

  useEffect(() => {
    const el = host.current;
    if (!el || !hasData) return undefined;
    const width = Math.max(200, el.clientWidth);
    let opts, data;
    if (kind === "line") {
      opts = lineOptions({ width, height, line, band, digits, yMax, fmt });
      data = [xs, line.values, ...(band ? [band.lows, band.highs] : [])];
    } else {
      opts = stackOptions({ width, height, stages });
      const cum = stages.map((_, k) => xs.map((__, i) => (stages.slice(0, k + 1).some((st) => !isNum(st.values[i])) ? null : stages.slice(0, k + 1).reduce((t, st) => t + st.values[i], 0))));
      data = [xs, ...[...cum].reverse()];
    }
    opts.hooks = { ...opts.hooks, setCursor: [(u) => {
      const i = u.cursor.idx;
      if (i == null) { setReadout(""); return; }
      const parts = cols.map((c) => (isNum(c.values[i]) ? `${c.label} ${c.format ? c.format(c.values[i]) : `${fmt(c.values[i], digits)}${unit ? ` ${unit}` : ""}`}` : null)).filter(Boolean);
      setReadout(parts.length ? `${fmtDay(dates[i])}: ${parts.join(", ")}` : `${fmtDay(dates[i])}: no reading`);
    }] };
    const u = new uPlot(opts, data, el);
    const ro = new ResizeObserver(() => u.setSize({ width: Math.max(200, el.clientWidth), height }));
    ro.observe(el);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { try { u.redraw(false); } catch { /* destroyed */ } });
    return () => { ro.disconnect(); u.destroy(); };
  }, [kind, xs, line, band, stages, height, digits, unit, yMax, hasData]);

  if (!hasData) return <p class="empty">{label}: no readings in this period.</p>;
  return (
    <div class={s.chart}>
      <div ref={host} class={s.canvas} role="img" aria-label={label} />
      <p class={`${s.readout} small muted`} aria-hidden="true">{readout || " "}</p>
      <details class={s.numbers}>
        <summary>Show numbers</summary>
        <div class="table-wrap" role="region" aria-label={`${label}, numbers`} tabIndex={0}>
          <table>
            <caption class="sr-only">{label}</caption>
            <thead><tr><th scope="col">Day</th>{cols.map((c) => <th scope="col" key={c.label}>{c.label}{unit && !c.format ? ` (${unit})` : ""}</th>)}</tr></thead>
            <tbody>{[...dates.keys()].reverse().map((i) => <tr key={dates[i]}><th scope="row">{fmtDay(dates[i])}</th>{cols.map((c) => <td key={c.label}>{isNum(c.values[i]) ? (c.format ? c.format(c.values[i]) : fmt(c.values[i], digits)) : "–"}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
