// Sparkline geometry for the glance tiles. Pure: values in, numbers and SVG path strings out.
// Coordinates are percentages (0..100 on both axes): the SVG stretches over the tile (preserveAspectRatio="none") and the
// end dot is an ordinary element placed with left/top percentages, so it stays round at any width.
const ok = (v) => typeof v === "number" && Number.isFinite(v);
const r1 = (v) => +v.toFixed(1);

/**
 * values: numbers, with null for missing points (they leave a gap in the line).
 * Returns null when there is no number, otherwise { count, min, max, latest, line, area, last: {x, y} }.
 * line and area are "" without a run of two or more points. A flat series is drawn in the middle; one point is just the end dot.
 */
export function sparkGeometry(values, { pad = 14, minSpan = 0 } = {}) {
  const real = (values || []).filter(ok);
  if (!real.length) return null;
  const n = values.length, min = Math.min(...real), max = Math.max(...real);
  const X = (i) => (n === 1 ? 50 : (i / (n - 1)) * 100);
  const span = Math.max(max - min, minSpan), top = (max + min + span) / 2; // minSpan: small wobbles stay small
  const Y = (v) => (span === 0 ? 50 : pad + ((top - v) / span) * (100 - 2 * pad));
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
