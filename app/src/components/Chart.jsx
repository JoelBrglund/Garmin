// Chart: the one uPlot chart for the whole app, in a Preact component. It knows nothing about Garmin data; tabs pass
// plain arrays. Every chart gets an accessible name (role="img" + label), a text readout of the hovered day and a
// "Show numbers" table (the canvas itself is invisible to screen readers).
//
//   <Chart label="Resting heart rate, last 30 days" dates={["2026-11-01", ...]} unit="bpm"
//          series={[{ label: "Resting HR", values: [52, 51, null, ...], color: "--s1" }]} />
//
// kind "line" (default): series = [{ label, values, color, mode: "line" | "dots", connect, format }]
//   mode "dots" draws each value as a dot (single readings); "line" joins them. Lines show dots only where a reading has
//   no neighbour (a line cannot draw it), or on every point with `dots`. `connect` joins across gaps.
//   band={{ lows, highs }}: a flat range (for example the usual HRV range) in the --band colour.
//   area: a very light flat fill under the first line. invert: a smaller number is better (pace), so the axis runs down.
//   yIncrs: allowed gaps between y ticks (for example [0.5, 1, 2] hours for clock times).
//   marks: [{ x: "2026-12-01", kind, label }]: small neutral ticks along the bottom of the plot for days worth a note (a hard
//   session, a poor night). Each kind gets its own lane and shape (first kind a tick, second a dot), shows in the hover
//   readout, in a "Notes" column of the table, and in a tiny key under the chart. Pass a memoised array; line charts only.
//   endLabel (default on): a dot and the value at the latest reading; "dot" leaves the value out (the heading shows it).
// kind "bars": one series, one bar per date (weeks).
// kind "stack": series from the bottom stage up, values added on top of each other (hours of sleep stages).
// tableCols: replaces the table columns ([{ label, values, format }]); readout(i): replaces the hover text.
// dates are ISO days. Colours are CSS tokens (--s1 ... --s4, --muted), read from the page. The first paint wipes in from
// the left with a short CSS animation (off with reduced motion). No gradients, glows or shadows.
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { fmtDay, isolated, num, withAlpha } from "../lib/util.js";
import s from "./Chart.module.css";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const DAY = 86400;
const FONT = '"Familjen Grotesk", system-ui, sans-serif';
const dateAxis = (_u, splits) => splits.map((v) => new Date(v * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }));
const lastIdx = (vals) => { for (let i = vals.length - 1; i >= 0; i--) if (isNum(vals[i])) return i; return -1; };

/** Seconds for each ISO date; two points on the same day are nudged apart so the x values stay strictly increasing. */
export function xValues(dates) {
  let prev = -Infinity;
  return dates.map((d) => { let x = Date.parse(`${d}T12:00:00Z`) / 1000; if (x <= prev) x = prev + 60; prev = x; return x; });
}

/** One mark lane: a tick is 9 px tall, a dot 6 px wide. LANE_SHARE is the part of the plot kept free for 0, 1 or 2 lanes. */
const LANE = 9;
const LANE_SHARE = [0, 0.1, 0.18];

function build({ el, kind, series, band, xs, width, height, invert, yMax, yIncrs, axisFmt, fmt, digits, area, dots, endLabel, marks, lanes }) {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const px = Math.round(root * 0.8125 * 10) / 10; // 0.8125rem: axis text follows the text-size setting
  const tok = (name) => getComputedStyle(el).getPropertyValue(name).trim();
  const bg = tok("--bg") || "black", text = tok("--text"), axis = tok("--axis"), muted = tok("--muted"), grid = tok("--grid");
  const main = Math.max(0, series.findIndex((x) => x.mode !== "dots"));
  const mainColor = tok(series[main].color || "--s1");
  const font = `${px}px ${FONT}`;
  const steps = xs.slice(1).map((x, i) => x - xs[i]).filter((d) => d > 600);
  const step = steps.length ? Math.min(...steps) : DAY;

  let uSeries, scaleY;
  if (kind === "bars" || kind === "stack") {
    // Stack tops are drawn highest first so each stage covers the one above it.
    const list = kind === "stack" ? [...series].reverse() : series.slice(0, 1);
    uSeries = list.map((x) => ({ label: x.label, fill: tok(x.color || "--s1"), stroke: tok(x.color || "--s1"), width: 0, points: { show: false }, paths: uPlot.paths.bars({ size: [0.7, 32], gap: 1 }) }));
    scaleY = kind === "stack" ? (_u, _min, max) => [0, Math.max(8, Math.ceil(max))] : (_u, _min, max) => [0, max > 0 ? max * 1.2 : 1];
  } else {
    uSeries = series.map((x, i) => {
      const stroke = tok(x.color || "--s1");
      if (x.mode === "dots") return { label: x.label, stroke, width: 0, spanGaps: false, points: { show: true, size: 6, fill: stroke, stroke, width: 0 } };
      const o = { label: x.label, stroke, width: 2.5, spanGaps: !!x.connect, points: { show: false } };
      const ring = { size: 6, fill: stroke, stroke: bg, width: 2 };
      if (dots) o.points = { show: true, ...ring };
      else if (!x.connect) o.points = { show: true, ...ring, filter: () => isolated(x.values) };
      if (area && i === main) o.fill = withAlpha(stroke, 0.1);
      return o;
    });
    if (band) {
      const edge = { stroke: "transparent", width: 0, spanGaps: true, points: { show: false } };
      uSeries.push({ ...edge, label: "Range low" }, { ...edge, label: "Range high" });
    }
    scaleY = (_u, min, max) => {
      const span = max - min, pad = span > 0 ? span * 0.2 : Math.abs(max) * 0.02 || 1;
      const room = (span + 2 * pad) * LANE_SHARE[lanes]; // free strip at the bottom for the marks
      return [yMax ? Math.max(0, min - pad - room) : min - pad - room, yMax ? Math.min(yMax, max + pad) : max + pad];
    };
  }

  const opts = {
    width, height, padding: [14, 14, 0, 0],
    legend: { show: false },
    cursor: { y: false, points: { show: false }, drag: { x: false, y: false } },
    scales: { x: { time: true, range: kind === "line" ? undefined : (_u, min, max) => [min - step / 2, max + step / 2] }, y: { dir: invert ? -1 : 1, range: scaleY } },
    axes: [
      { stroke: muted, grid: { show: false }, ticks: { stroke: axis, width: 1, size: 4 }, font, size: Math.ceil(px * 2.3), space: Math.ceil(px * 6.5), values: dateAxis },
      {
        stroke: muted, grid: { stroke: grid, width: 1 }, ticks: { show: false }, font, incrs: kind === "stack" ? [1, 2, 4] : yIncrs,
        values: axisFmt ? (_u, splits) => splits.map(axisFmt) : undefined,
        // Wide enough for the longest label at the current text size.
        size: (u, vals, i, cycle) => {
          const a = u.axes[i];
          if (cycle > 1) return a._size;
          let w = 0;
          if (vals) { u.ctx.font = a.font[0]; w = Math.max(...vals.map((v) => u.ctx.measureText(v).width)) / uPlot.pxRatio; }
          return Math.ceil(a.gap + w + 4);
        },
      },
    ],
    series: [{}, ...uSeries],
    bands: [], hooks: {},
  };
  if (band) opts.bands.push({ series: [uSeries.length, uSeries.length - 1], fill: tok("--band") });
  if (kind === "line" && endLabel) {
    opts.hooks.draw = [(u) => {
      const v = series[main].values, i = lastIdx(v);
      if (i < 0) return;
      const r = uPlot.pxRatio, ctx = u.ctx;
      const x = u.valToPos(u.data[0][i], "x", true), y = u.valToPos(v[i], "y", true);
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, 5.5 * r, 0, Math.PI * 2);
      ctx.fillStyle = mainColor; ctx.fill(); ctx.lineWidth = 2 * r; ctx.strokeStyle = bg; ctx.stroke();
      if (endLabel === "dot") { ctx.restore(); return; }
      ctx.font = `700 ${px * 1.3 * r}px ${FONT}`; ctx.fillStyle = text; ctx.textAlign = "right";
      const above = y - px * 1.8 * r > u.bbox.top;
      ctx.textBaseline = above ? "bottom" : "top";
      ctx.lineJoin = "round"; ctx.lineWidth = 4 * r; ctx.strokeStyle = bg; // page-coloured outline keeps the number readable over the line
      const at = Math.min(x + 4 * r, u.bbox.left + u.bbox.width), ty = above ? y - 9 * r : y + 9 * r;
      ctx.strokeText(fmt(v[i], digits), at, ty);
      ctx.fillText(fmt(v[i], digits), at, ty);
      ctx.restore();
    }];
  }
  if (kind === "line" && lanes) {
    opts.hooks.draw = [...(opts.hooks.draw || []), (u) => {
      const r = uPlot.pxRatio, ctx = u.ctx, base = u.bbox.top + u.bbox.height;
      ctx.save();
      ctx.fillStyle = tok("--text-2");
      for (const m of marks) {
        const x = u.valToPos(u.data[0][m.i], "x", true);
        if (m.lane === 0) ctx.fillRect(x - r, base - (LANE + 1) * r, 2 * r, LANE * r);
        else { ctx.beginPath(); ctx.arc(x, base - (LANE + 8) * r, 3 * r, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.restore();
    }];
  }
  return opts;
}

export function Chart({
  kind = "line", label, dates, series, unit = "", digits = 0, fmt = num, axisFmt = null, height = 190, invert = false, yMax = 0, yIncrs = undefined,
  band = null, area = false, dots = false, endLabel = kind === "line", legend, tableCols = null, readout: readoutFor = null,
  empty = "No readings in this period.", table = true, marks = null,
}) {
  const host = useRef(null);
  const [readout, setReadout] = useState("");
  const xs = useMemo(() => (kind === "line" ? xValues(dates) : dates.map((d) => Date.parse(`${d}T12:00:00Z`) / 1000)), [kind, dates]);
  const hasBand = !!band && band.lows.some(isNum) && band.highs.some(isNum);
  const hasData = series.some((x) => x.values.some((v) => isNum(v) && (kind !== "bars" || v > 0)));
  const cell = (x, i) => (isNum(x.values[i]) ? `${(x.format || fmt)(x.values[i], digits)}${unit && !x.format ? ` ${unit}` : ""}` : null);
  const cols = tableCols || [
    ...series.map((x) => ({ label: x.label, values: x.values, format: x.format })),
    ...(hasBand ? [{ label: `Usual range (${unit})`, noUnit: true, text: (i) => (isNum(band.lows[i]) && isNum(band.highs[i]) ? `${num(band.lows[i], 1)} to ${num(band.highs[i], 1)}` : "–") }] : []),
  ];
  // Marks by chart index; a kind's lane is the order it first appears in (0 tick, 1 dot).
  const mk = useMemo(() => {
    if (kind !== "line" || invert || !marks) return { list: [], keys: [], at: {} };
    const keys = [];
    const list = marks.map((m) => {
      const i = dates.indexOf(m.x);
      if (i < 0) return null;
      let lane = keys.findIndex((k) => k.kind === m.kind);
      if (lane < 0) lane = keys.push({ kind: m.kind, label: m.label }) - 1;
      return { i, lane: Math.min(lane, 1), label: m.label };
    }).filter(Boolean);
    const at = {};
    for (const m of list) (at[m.i] ||= []).push(m.label);
    return { list, keys, at };
  }, [kind, invert, marks, dates]);
  const lanes = Math.min(2, mk.keys.length);
  const notes = (i) => (mk.at[i] || []).join(", ");
  const colsAll = lanes ? [...cols, { label: "Notes", noUnit: true, text: (i) => notes(i) || "–" }] : cols;
  const keyed = series.filter((x) => x.mode !== "dots");
  const showLegend = legend ?? (kind === "stack" || keyed.length > 1);
  const when = kind === "bars" ? "Week of " : "";

  useEffect(() => {
    const el = host.current;
    if (!el || !hasData) return undefined;
    const size = () => ({ width: Math.max(200, el.clientWidth), height });
    const opts = build({ el, kind, series, band: hasBand ? band : null, xs, ...size(), invert, yMax, yIncrs, axisFmt, fmt, digits, area, dots, endLabel, marks: mk.list, lanes });
    opts.hooks.setCursor = [(u) => {
      const i = u.cursor.idx;
      if (i == null) { setReadout(""); return; }
      const text = readoutFor ? readoutFor(i) : series.map((x) => { const t = cell(x, i); return t ? `${series.length > 1 ? `${x.label} ` : ""}${t}` : null; }).filter(Boolean).join(", ");
      setReadout(`${when}${fmtDay(dates[i])}: ${text || "no reading"}${notes(i) ? `. ${notes(i)}` : ""}`);
    }];
    let data;
    if (kind === "stack") {
      const cum = series.map((_, k) => xs.map((__, i) => (series.slice(0, k + 1).some((x) => !isNum(x.values[i])) ? null : series.slice(0, k + 1).reduce((t, x) => t + x.values[i], 0))));
      data = [xs, ...cum.reverse()];
    } else {
      data = [xs, ...(kind === "bars" ? series.slice(0, 1) : series).map((x) => x.values), ...(hasBand ? [band.lows, band.highs] : [])];
    }
    const u = new uPlot(opts, data, el);
    const ro = new ResizeObserver(() => u.setSize(size()));
    ro.observe(el);
    if (document.fonts?.ready) document.fonts.ready.then(() => { try { u.redraw(false); } catch { /* destroyed */ } });
    return () => { ro.disconnect(); u.destroy(); };
  }, [kind, xs, series, dates, band, height, digits, unit, invert, yMax, yIncrs, area, dots, endLabel, hasData, hasBand, mk, lanes]);

  if (!hasData) return <p class="empty">{empty}</p>;
  return (
    <div class={s.chart}>
      <div ref={host} class={s.canvas} role="img" aria-label={label} />
      {showLegend && <p class={`${s.legend} small`}>{(kind === "stack" ? series : keyed).map((x) => <span key={x.label}><i style={{ background: `var(${x.color})` }} />{x.label}</span>)}</p>}
      {lanes > 0 && <p class={`${s.legend} small`}>{mk.keys.slice(0, 2).map((k, n) => <span key={k.kind}><i class={n ? s.dot : s.tick} />{k.label}</span>)}</p>}
      <p class={`${s.readout} small muted`} aria-hidden="true" hidden={!readout}>{readout}</p>
      {table && (
        <details class={s.numbers}>
          <summary>Show numbers</summary>
          <div class="table-wrap" role="region" aria-label={`${label}, numbers`} tabIndex={0}>
            <table>
              <caption class="sr-only">{label}</caption>
              <thead><tr><th scope="col">{kind === "bars" ? "Week of" : "Day"}</th>{colsAll.map((c) => <th scope="col" key={c.label}>{c.label}{unit && !c.format && !c.noUnit ? ` (${unit})` : ""}</th>)}</tr></thead>
              <tbody>{[...dates.keys()].reverse().map((i) => (
                <tr key={`${dates[i]}-${i}`}><th scope="row">{fmtDay(dates[i])}</th>{colsAll.map((c) => {
                  const v = c.values?.[i];
                  return <td key={c.label}>{c.text ? c.text(i) : isNum(v) ? (c.format || fmt)(v, digits) : v == null ? "–" : String(v)}</td>;
                })}</tr>
              ))}</tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
