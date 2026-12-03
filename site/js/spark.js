// Sparklines for the "At a glance" tiles: a tiny line with a soft area and an end dot, no axes.
// sparkGeometry() is pure (values in, numbers and path strings out) so it can be tested without a browser.
// Coordinates are percentages (0..100 on both axes): the SVG stretches over the tile (preserveAspectRatio="none") and the
// end dot is an ordinary element placed with left/top percentages, so it stays round at any width.

import { h } from "./html.js";
import { nz } from "./util.js";

const ok = (v) => nz(v) && typeof v === "number" && Number.isFinite(v);
const r1 = (v) => +v.toFixed(1);

/**
 * values: numbers, with null/undefined/NaN for missing points (they leave a gap in the line).
 * Returns null when there is no number at all, otherwise
 * { count, min, max, latest, line, area, last: {x, y} } where line/area are SVG path data ("" when no run of 2+ points).
 * A flat series is drawn in the middle; a single point has no line, just the end dot (centred).
 */
export function sparkGeometry(values, { pad = 12 } = {}) {
  const real = values.filter(ok);
  if (!real.length) return null;
  const n = values.length, min = Math.min(...real), max = Math.max(...real);
  const X = (i) => (n === 1 ? 50 : (i / (n - 1)) * 100);
  const Y = (v) => (max === min ? 50 : pad + (1 - (v - min) / (max - min)) * (100 - 2 * pad));
  const runs = [];
  let cur = [], last = null, latest = null;
  values.forEach((v, i) => {
    if (!ok(v)) { if (cur.length) runs.push(cur); cur = []; return; }
    const p = [r1(X(i)), r1(Y(v))];
    cur.push(p); last = { x: p[0], y: p[1] }; latest = v;
  });
  if (cur.length) runs.push(cur);
  const long = runs.filter((r) => r.length > 1);
  const line = long.map((r) => r.map(([x, y], k) => `${k ? "L" : "M"}${x},${y}`).join("")).join("");
  const area = long.map((r) => `M${r[0][0]},100${r.map(([x, y]) => `L${x},${y}`).join("")}L${r[r.length - 1][0]},100Z`).join("");
  return { count: real.length, min, max, latest, line, area, last };
}

/** The tile's sparkline. name/fmt build the screen-reader text: "<name>: latest X, range A to B". Empty string without data. */
export function sparkHtml(values, { color, name, fmt = (v) => String(v) }) {
  const g = sparkGeometry(values);
  if (!g) return "";
  const label = `${name}: latest ${fmt(g.latest)}, range ${fmt(g.min)} to ${fmt(g.max)}`;
  return h`<div class="spark" role="img" aria-label="${label}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">${g.line ? h`<path class="spark-area" d="${g.area}" fill="${color}"/><path class="spark-line" d="${g.line}" stroke="${color}"/>` : ""}</svg><i class="spark-dot" style="left:${g.last.x}%;top:${g.last.y}%;background:${color}"></i></div>`;
}
