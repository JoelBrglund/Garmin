// Estimated 1RM of one lift over time: a local uPlot wrapper (the shared Chart has no points or end label). Same
// accessibility contract as the other charts: a named image, a text readout, and a "Show numbers" table.
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { buildOptions } from "../../components/Chart.jsx";
import { fmtDay, num } from "../../lib/util.js";
import s from "./LiftChart.module.css";

const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const seconds = (iso) => Date.parse(`${iso}T12:00:00Z`) / 1000;

export default function LiftChart({ label, unit, series }) {
  const host = useRef(null);
  const [readout, setReadout] = useState("");
  const xs = useMemo(() => series.dates.map(seconds), [series]);

  useEffect(() => {
    const el = host.current;
    if (!el) return undefined;
    const base = buildOptions({ width: Math.max(200, el.clientWidth), height: 200, series: [] });
    const stroke = token("--s1"), bg = token("--bg") || "#000";
    const many = series.values.length >= 40;
    const opts = {
      ...base, padding: [12, 16, 0, 0],
      series: [{}, { label: "1RM", stroke, width: 2.5, points: { show: !many, size: 6, fill: stroke, stroke: bg, width: 2 } }],
      cursor: { ...base.cursor, points: { show: false } },
      scales: { x: { time: true }, y: { range: (u, min, max) => { const pad = Math.max((max - min) * 0.2, 1); return [min - pad, max + pad]; } } },
      hooks: {
        draw: [(u) => {
          const i = series.values.length - 1, r = uPlot.pxRatio, ctx = u.ctx;
          const x = u.valToPos(u.data[0][i], "x", true), y = u.valToPos(series.values[i], "y", true);
          ctx.save();
          ctx.beginPath(); ctx.arc(x, y, 5.5 * r, 0, Math.PI * 2); ctx.fillStyle = stroke; ctx.fill(); ctx.lineWidth = 2 * r; ctx.strokeStyle = bg; ctx.stroke();
          ctx.font = `700 ${17 * r}px "Barlow Condensed", system-ui, sans-serif`; ctx.fillStyle = token("--text"); ctx.textAlign = "right"; ctx.textBaseline = "bottom";
          ctx.fillText(num(series.values[i]), Math.min(x + 4 * r, u.bbox.left + u.bbox.width), y - 9 * r);
          ctx.restore();
        }],
        setCursor: [(u) => {
          const i = u.cursor.idx;
          setReadout(i == null ? "" : `${fmtDay(series.dates[i])}: 1RM ${num(series.values[i])} ${unit}, best set ${series.rows[i].set}`);
        }],
      },
    };
    const u = new uPlot(opts, [xs, series.values], el);
    const ro = new ResizeObserver(() => u.setSize({ width: Math.max(200, el.clientWidth), height: 200 }));
    ro.observe(el);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { try { u.redraw(false); } catch { /* destroyed */ } });
    return () => { ro.disconnect(); u.destroy(); };
  }, [series, xs, unit]);

  return (
    <div class={s.chart}>
      <div ref={host} class={s.canvas} role="img" aria-label={label} />
      <p class={`${s.readout} small muted`} aria-hidden="true">{readout || " "}</p>
      <details class={s.numbers}>
        <summary>Show numbers</summary>
        <div class="table-wrap" role="region" aria-label={`${label}, numbers`} tabIndex={0}>
          <table>
            <caption class="sr-only">{label}</caption>
            <thead><tr><th scope="col">Day</th><th scope="col">Estimated 1RM</th><th scope="col">Best set</th></tr></thead>
            <tbody>{[...series.rows.keys()].reverse().map((i) => <tr key={series.dates[i]}><th scope="row">{fmtDay(series.dates[i])}</th><td>{series.rows[i].e1rm}</td><td>{series.rows[i].set}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
