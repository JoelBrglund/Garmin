// Hand-drawn SVG charts (no library): the chart itself with its hover tooltip, the "Show numbers" table and the card.

import { foldCard } from "./fold.js";
import { h, setHtml } from "./html.js";
import { $, css } from "./ui.js";
import { num, nz } from "./util.js";

const NS = "http://www.w3.org/2000/svg";

function niceTicks(min, max, count = 4) {
  if (min === max) { max = min + 1; min = Math.max(0, min - 1); }
  const span = max - min;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0);
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(6));
  return ticks;
}
const compact = (v) => Math.abs(v) >= 1000 ? `${+(v / 1000).toFixed(1)}K` : `${+v.toFixed(1)}`;

let CHART_ID = 0;

// Everything the drawing steps share: size, padding, value range, axis ticks and the two scale functions (index -> x, value -> y).
// Returns null when there is nothing to draw.
function chartGeometry(el, cfg) {
  const W = el.clientWidth > 100 ? el.clientWidth : 300, H = cfg.height || 170; // a transient tiny width (headless full-page capture, tab switch) must not give negative rect widths
  const endLabel = cfg.endLabel ?? true; // the last point of the last series is labelled directly (the 7-day average on two-line charts)
  const padL = 34, padR = cfg.type === "line" && endLabel ? 34 : 6, padT = cfg.type === "bar" ? 20 : 10, padB = 22;
  const pw = W - padL - padR, ph = H - padT - padB;
  const n = cfg.labels.length;
  const stacked = cfg.type === "stack";
  const all = [];
  for (let i = 0; i < n; i++) {
    if (stacked) all.push(cfg.series.reduce((a, s) => a + (s.values[i] || 0), 0));
    else cfg.series.forEach((s) => nz(s.values[i]) && all.push(s.values[i]));
    if (cfg.band) [cfg.band.lo[i], cfg.band.hi[i]].forEach((v) => nz(v) && all.push(v));
  }
  if (!all.length) return null;
  let lo = cfg.type === "line" ? Math.min(...all) : 0, hi = Math.max(...all);
  if (cfg.yMin !== undefined) lo = Math.min(cfg.yMin, lo);
  if (cfg.type === "line") { const padV = (hi - lo) * 0.1 || 1; lo = Math.max(cfg.yMin ?? -Infinity, lo - padV); hi += padV; }
  if (cfg.yMax !== undefined) hi = Math.min(hi, cfg.yMax);
  const ticks = niceTicks(lo, hi);
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const Y = (v) => padT + ph - ((v - y0) / (y1 - y0)) * ph;
  const band = pw / Math.max(n, 1);
  let X;
  if (cfg.x) {
    const xmin = cfg.x[0], xmax = cfg.x[n - 1];
    X = (i) => padL + (xmax === xmin ? pw / 2 : ((cfg.x[i] - xmin) / (xmax - xmin)) * pw);
  } else if (cfg.type === "line") X = (i) => padL + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);
  else X = (i) => padL + band * (i + 0.5);
  return { W, H, endLabel, padL, padR, padT, pw, ph, n, stacked, ticks, y0, Y, X, band, bw: Math.max(1.5, Math.min(24, band * 0.72)) };
}

// The text read out for the chart (screen readers): latest value and range of the first series.
function chartSummary(cfg) {
  const fmtA = cfg.yFmt || ((v) => num(v)), v0 = cfg.series[0].values.filter(nz);
  return cfg.type === "line" && v0.length ? `: latest ${fmtA(v0[v0.length - 1])}, range ${fmtA(Math.min(...v0))} to ${fmtA(Math.max(...v0))}` : "";
}

// Grid lines, y axis numbers, about 5 x labels and the normal-range band.
function axesSvg(g, cfg) {
  const { W, H, padL, padR, pw, n, ticks, X, Y } = g;
  const s = [h`<g class="grid">${ticks.map((t) => h`<line x1="${padL}" x2="${W - padR}" y1="${Y(t)}" y2="${Y(t)}"/>`)}</g>`];
  s.push(ticks.map((t) => h`<text class="axis-text" x="${padL - 6}" y="${Y(t) + 4}" text-anchor="end">${(cfg.axisFmt || compact)(t)}</text>`));
  // x labels: about 5, evenly spaced
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 64))));
  for (let i = 0; i < n; i += step) {
    s.push(h`<text class="axis-text" x="${X(i)}" y="${H - 5}" text-anchor="middle">${cfg.labels[i]}</text>`);
  }
  if (cfg.band) {
    let top = "", bot = "";
    for (let i = 0; i < n; i++) if (nz(cfg.band.hi[i]) && nz(cfg.band.lo[i])) { top += `${top ? "L" : "M"}${X(i)},${Y(cfg.band.hi[i])}`; bot = `L${X(i)},${Y(cfg.band.lo[i])}` + bot; }
    if (top) s.push(h`<path class="band" d="${top}${bot}Z"/>`);
  }
  return s;
}

// A bar with rounded top corners.
const rTop = (x, y, w, bh, r) => { r = Math.min(r, bh, w / 2); return `M${x},${y + bh}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + bh}Z`; };

function barsSvg(g, cfg) {
  const { padL, padR, W, n, X, Y, y0, bw } = g;
  const s = [], sr = cfg.series[0];
  for (let i = 0; i < n; i++) {
    const v = sr.values[i]; if (!nz(v) || v <= 0) continue;
    const y = Y(v), bh = Y(y0) - y;
    s.push(h`<path d="${rTop(X(i) - bw / 2, y, bw, bh, 4)}" fill="${sr.color}"/>`);
  }
  // direct labels: the latest bar and the highest bar
  const vals = sr.values.map((v) => (nz(v) && v > 0 ? v : 0)), top = vals.indexOf(Math.max(...vals)), last = n - 1;
  const label = (i) => { if (vals[i] > 0) s.push(h`<text class="bar-label" x="${Math.min(W - padR - 8, Math.max(padL + 8, X(i)))}" y="${Y(vals[i]) - 5}" text-anchor="middle">${(cfg.barFmt || cfg.axisFmt || compact)(vals[i])}</text>`); };
  if (cfg.barLabels !== false && n > 1 && vals[top] > 0) { label(last); if (top <= last - 3) label(top); }
  if (cfg.goal) s.push(h`<line x1="${padL}" x2="${W - padR}" y1="${Y(cfg.goal)}" y2="${Y(cfg.goal)}" stroke="${css("--axis")}" stroke-width="1"/>`);
  return s;
}

function stackedBarsSvg(g, cfg) {
  const { n, X, Y, bw } = g;
  const s = [];
  for (let i = 0; i < n; i++) {
    let acc = 0;
    const segs = cfg.series.map((sr) => sr.values[i] || 0);
    const last = segs.map((v) => v > 0).lastIndexOf(true);
    segs.forEach((v, k) => {
      if (v <= 0) return;
      const yTop = Y(acc + v), yBot = Y(acc); acc += v;
      const bh = Math.max(0, yBot - yTop - (k === last ? 0 : 2)); // 2px surface gap between segments
      const y = yTop + (k === last ? 0 : 2);
      s.push(k === last ? h`<path d="${rTop(X(i) - bw / 2, yTop, bw, yBot - yTop, 4)}" fill="${cfg.series[k].color}"/>`
        : h`<rect x="${X(i) - bw / 2}" y="${y}" width="${bw}" height="${bh}" fill="${cfg.series[k].color}"/>`);
    });
  }
  return s;
}

// One line per series, with the soft area under a single line, dots and the end-point label.
function linesSvg(g, cfg, gid) {
  const { n, X, Y, y0, endLabel } = g;
  const s = [];
  cfg.series.forEach((sr, si) => {
    let d = "", pen = false, lastI = -1;
    for (let i = 0; i < n; i++) {
      const v = sr.values[i];
      if (!nz(v)) { if (!cfg.connect) pen = false; continue; }
      d += `${pen ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; lastI = i;
    }
    if (cfg.series.length === 1 && cfg.area !== false) { // soft fill under the line, one piece per run of points
      let seg = [], area = "";
      const flush = () => { if (seg.length > 1) area += `M${seg[0][0]},${Y(y0)}` + seg.map(([x, y]) => `L${x},${y}`).join("") + `L${seg[seg.length - 1][0]},${Y(y0)}Z`; seg = []; };
      for (let i = 0; i < n; i++) { const v = sr.values[i]; if (!nz(v)) { if (!cfg.connect) flush(); continue; } seg.push([X(i).toFixed(1), Y(v).toFixed(1)]); }
      flush();
      if (area) s.push(h`<path class="area" d="${area}" fill="url(#${gid})"/>`);
    }
    s.push(h`<path class="line${sr.thin ? " thin" : ""}" d="${d}" stroke="${sr.color}"/>`);
    const pts = sr.values.filter(nz).length;
    if (pts && pts <= 2 || cfg.dots && !sr.thin) sr.values.forEach((v, i) => { if (nz(v)) s.push(h`<circle class="dot" cx="${X(i)}" cy="${Y(v)}" r="4" fill="${sr.color}"/>`); });
    if (lastI >= 0) {
      s.push(h`<circle class="dot" cx="${X(lastI)}" cy="${Y(sr.values[lastI])}" r="4" fill="${sr.color}"/>`);
      if (endLabel && si === cfg.series.length - 1) s.push(h`<text class="end-label" x="${X(lastI) + 7}" y="${Y(sr.values[lastI]) + 4}">${(cfg.axisFmt || compact)(sr.values[lastI])}</text>`);
    }
  });
  return s;
}

// The whole <svg>: the parts above, the hover crosshair and the transparent area that catches the pointer.
function chartSvg(g, cfg, gid) {
  const { W, H, padL, padT, pw, ph } = g;
  const s = [h`<svg xmlns="${NS}" viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${(cfg.title || "chart") + chartSummary(cfg)}">`];
  if (cfg.type === "line" && cfg.series.length === 1) s.push(h`<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cfg.series[0].color}" stop-opacity="0.24"/><stop offset="1" stop-color="${cfg.series[0].color}" stop-opacity="0"/></linearGradient></defs>`);
  s.push(axesSvg(g, cfg));
  s.push(cfg.type === "bar" ? barsSvg(g, cfg) : g.stacked ? stackedBarsSvg(g, cfg) : linesSvg(g, cfg, gid));
  s.push(h`<line class="cross" x1="0" x2="0" y1="${padT}" y2="${padT + ph}" visibility="hidden"/>`);
  s.push(h`<g class="hover-dots"></g><rect x="${padL}" y="0" width="${pw}" height="${H}" fill="transparent" class="hit"/>`);
  s.push(h`</svg>`);
  return h`${s}`;
}

// Hover / touch tooltip: crosshair, dots on the line(s) and a small box with the values at the nearest point.
function bindTooltip(el, g, cfg) {
  const { W, n, stacked, X, Y } = g;
  const svg = el.querySelector("svg"), cross = svg.querySelector(".cross"), hd = svg.querySelector(".hover-dots");
  const tip = $("#tooltip");
  const show = (ev) => {
    const rect = svg.getBoundingClientRect();
    const px = (ev.clientX - rect.left) * (W / rect.width);
    let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const d = Math.abs(X(i) - px); if (d < bd) { bd = d; best = i; } }
    const vals = cfg.series.map((sr) => ({ sr, v: sr.values[best] }));
    if (!vals.some((o) => nz(o.v))) return hide();
    cross.setAttribute("x1", X(best)); cross.setAttribute("x2", X(best)); cross.setAttribute("visibility", "visible");
    setHtml(hd, h`${cfg.type === "line" ? vals.filter((o) => nz(o.v)).map((o) => h`<circle class="dot" cx="${X(best)}" cy="${Y(o.v)}" r="5" fill="${o.sr.color}"/>`) : ""}`);
    const fmt = cfg.yFmt || ((v) => num(v));
    const html = [h`<div class="t-head">${(cfg.tipLabels || cfg.labels)[best]}</div>`];
    html.push(vals.map((o) => h`<div class="t-row"><i style="background:${o.sr.color}"></i>${cfg.series.length > 1 ? o.sr.name + ": " : ""}<b>${nz(o.v) ? fmt(o.v) : "–"}</b></div>`));
    if (stacked) html.push(h`<div class="t-row">Total: <b>${fmt(vals.reduce((a, o) => a + (o.v || 0), 0))}</b></div>`);
    if (cfg.band && nz(cfg.band.lo[best])) html.push(h`<div class="t-row muted">Normal range: ${fmt(cfg.band.lo[best])}–${fmt(cfg.band.hi[best])}</div>`);
    setHtml(tip, h`${html}`); tip.hidden = false;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = ev.clientX + 12; if (left + tw > innerWidth - 8) left = ev.clientX - tw - 12;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, rect.top + 4 - th)}px`;
  };
  const hide = () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); hd.replaceChildren(); };
  const hit = svg.querySelector(".hit");
  hit.addEventListener("pointermove", show);
  hit.addEventListener("pointerdown", show);
  hit.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); });
  el._hide = hide;
}

/**
 * chart(el, cfg) draws a line, bar or stacked-bar chart with a hover tooltip (and redraws when the width changes).
 * cfg: { type, labels[], tipLabels[], x[] (optional numeric x), series:[{name, color, values[]}],
 *        yFmt(v), band:{lo[],hi[]}, yMin, height, connect, endLabel }
 */
function chart(el, cfg) {
  el.classList.add("chart");
  const draw = () => {
    el._lastW = el.clientWidth;
    const g = chartGeometry(el, cfg);
    if (!g) { setHtml(el, h`<p class="empty">No data for this period.</p>`); return; }
    setHtml(el, chartSvg(g, cfg, `cg${++CHART_ID}`));
    bindTooltip(el, g, cfg);
  };
  draw();
  el._draw = draw;
  if (!el._ro) {
    el._ro = new ResizeObserver(() => { if (el.clientWidth !== el._lastW) draw(); });
    el._ro.observe(el);
  }
}

export function bindCharts() {
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".chart")) $("#tooltip").hidden = true; });
  addEventListener("scroll", () => { $("#tooltip").hidden = true; }, { passive: true });
}

function tableView(cfg) {
  const fmt = cfg.yFmt || ((v) => num(v));
  const head = h`<tr><th>${cfg.xName || "Date"}</th>${cfg.series.map((s) => h`<th>${s.name}</th>`)}</tr>`;
  const body = cfg.labels.map((_, i) => i).reverse()
    .filter((i) => cfg.series.some((s) => nz(s.values[i])))
    .map((i) => h`<tr><td>${(cfg.tipLabels || cfg.labels)[i]}</td>${cfg.series.map((s) => h`<td>${nz(s.values[i]) ? fmt(s.values[i]) : "–"}</td>`)}</tr>`);
  return h`<details><summary>Show numbers</summary><div class="table-wrap" tabindex="0" role="region" aria-label="${cfg.title || "Chart"}: table of values"><table>${head}${body}</table></div></details>`;
}

// Card with a chart (and a table of the numbers underneath). cfg.headRight is HTML (h``); note is plain text.
// With cfg.fold = { id } the card is a collapsible <details>: the summary shows the title and the latest value, and the chart
// is drawn again when the card is opened (a closed card has no width to measure).
export function chartCard(container, title, cfg, note = "") {
  const legend = cfg.series.length > 1
    ? h`<div class="legend" style="margin-bottom:6px">${cfg.series.map((s) => h`<span><i style="background:${s.color}"></i>${s.name}</span>`)}</div>` : "";
  const rest = h`${legend}<div class="chart-box"></div>${note ? h`<p class="note">${note}</p>` : ""}${cfg.noTable ? "" : tableView({ ...cfg, title })}`;
  let card, box;
  if (cfg.fold) {
    const fmt = cfg.yFmt || ((v) => num(v)), v0 = cfg.series[0].values.filter(nz);
    const f = foldCard(container, { id: cfg.fold.id, title, value: v0.length ? fmt(v0[v0.length - 1]) : "" });
    card = f.el;
    setHtml(f.body, h`${cfg.headRight ? h`<div class="card-head">${cfg.headRight}</div>` : ""}${rest}`);
    box = card.querySelector(".chart-box");
    card.addEventListener("toggle", () => { if (card.open && box._draw) box._draw(); });
  } else {
    card = document.createElement("section");
    card.className = "card";
    setHtml(card, h`<div class="card-head"><h2>${title}</h2>${cfg.headRight || ""}</div>${rest}`);
    container.appendChild(card);
    box = card.querySelector(".chart-box");
  }
  chart(box, { ...cfg, title });
  return card;
}
