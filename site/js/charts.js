// Hand-drawn SVG charts (no library): the chart itself with its hover tooltip, the "Show numbers" table and the card.

import { $, css } from "./ui.js";
import { esc, num, nz } from "./util.js";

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

/**
 * chart(el, cfg) draws a line, bar or stacked-bar chart with a hover tooltip.
 * cfg: { type, labels[], tipLabels[], x[] (optional numeric x), series:[{name, color, values[]}],
 *        yFmt(v), band:{lo[],hi[]}, yMin, height, connect, endLabel }
 */
let CHART_ID = 0;
function chart(el, cfg) {
  el.classList.add("chart");
  const draw = () => {
    const W = el.clientWidth || 300, H = cfg.height || 170;
    const endLabel = cfg.endLabel ?? cfg.series.length === 1; // two-line charts rely on legend + tooltip
    const padL = 34, padR = cfg.type === "line" && endLabel ? 30 : 6, padT = 10, padB = 22;
    const pw = W - padL - padR, ph = H - padT - padB;
    const n = cfg.labels.length;
    const stacked = cfg.type === "stack";
    const all = [];
    for (let i = 0; i < n; i++) {
      if (stacked) all.push(cfg.series.reduce((a, s) => a + (s.values[i] || 0), 0));
      else cfg.series.forEach((s) => nz(s.values[i]) && all.push(s.values[i]));
      if (cfg.band) [cfg.band.lo[i], cfg.band.hi[i]].forEach((v) => nz(v) && all.push(v));
    }
    if (!all.length) { el.innerHTML = `<p class="empty">No data for this period.</p>`; return; }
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

    const fmtA = cfg.yFmt || ((v) => num(v)), v0 = cfg.series[0].values.filter(nz);
    const summary = cfg.type === "line" && v0.length ? `: latest ${fmtA(v0[v0.length - 1])}, range ${fmtA(Math.min(...v0))} to ${fmtA(Math.max(...v0))}` : "";
    const gid = `cg${++CHART_ID}`;
    let s = `<svg xmlns="${NS}" viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc((cfg.title || "chart") + summary)}">`;
    if (cfg.type === "line" && cfg.series.length === 1) s += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cfg.series[0].color}" stop-opacity="0.24"/><stop offset="1" stop-color="${cfg.series[0].color}" stop-opacity="0"/></linearGradient></defs>`;
    s += `<g class="grid">${ticks.map((t) => `<line x1="${padL}" x2="${W - padR}" y1="${Y(t)}" y2="${Y(t)}"/>`).join("")}</g>`;
    s += ticks.map((t) => `<text class="axis-text" x="${padL - 6}" y="${Y(t) + 4}" text-anchor="end">${esc((cfg.axisFmt || compact)(t))}</text>`).join("");
    // x labels: about 5, evenly spaced
    const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 64))));
    for (let i = 0; i < n; i += step) {
      s += `<text class="axis-text" x="${X(i)}" y="${H - 5}" text-anchor="middle">${esc(cfg.labels[i])}</text>`;
    }
    if (cfg.band) {
      let top = "", bot = "";
      for (let i = 0; i < n; i++) if (nz(cfg.band.hi[i]) && nz(cfg.band.lo[i])) { top += `${top ? "L" : "M"}${X(i)},${Y(cfg.band.hi[i])}`; bot = `L${X(i)},${Y(cfg.band.lo[i])}` + bot; }
      if (top) s += `<path class="band" d="${top}${bot}Z"/>`;
    }
    const bw = Math.max(1.5, Math.min(24, band * 0.72));
    const rTop = (x, y, w, h, r) => { r = Math.min(r, h, w / 2); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; };
    if (cfg.type === "bar") {
      const sr = cfg.series[0];
      for (let i = 0; i < n; i++) {
        const v = sr.values[i]; if (!nz(v) || v <= 0) continue;
        const y = Y(v), h = Y(y0) - y;
        s += `<path d="${rTop(X(i) - bw / 2, y, bw, h, 4)}" fill="${sr.color}"/>`;
      }
      if (cfg.goal) s += `<line x1="${padL}" x2="${W - padR}" y1="${Y(cfg.goal)}" y2="${Y(cfg.goal)}" stroke="${css("--axis")}" stroke-width="1"/>`;
    } else if (stacked) {
      for (let i = 0; i < n; i++) {
        let acc = 0;
        const segs = cfg.series.map((sr) => sr.values[i] || 0);
        const last = segs.map((v) => v > 0).lastIndexOf(true);
        segs.forEach((v, k) => {
          if (v <= 0) return;
          const yTop = Y(acc + v), yBot = Y(acc); acc += v;
          const h = Math.max(0, yBot - yTop - (k === last ? 0 : 2)); // 2px surface gap between segments
          const y = yTop + (k === last ? 0 : 2);
          s += k === last ? `<path d="${rTop(X(i) - bw / 2, yTop, bw, yBot - yTop, 4)}" fill="${cfg.series[k].color}"/>`
            : `<rect x="${X(i) - bw / 2}" y="${y}" width="${bw}" height="${h}" fill="${cfg.series[k].color}"/>`;
        });
      }
    } else {
      cfg.series.forEach((sr) => {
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
          if (area) s += `<path class="area" d="${area}" fill="url(#${gid})"/>`;
        }
        s += `<path class="line" d="${d}" stroke="${sr.color}"/>`;
        const pts = sr.values.filter(nz).length;
        if (pts && pts <= 2 || cfg.dots) sr.values.forEach((v, i) => { if (nz(v)) s += `<circle class="dot" cx="${X(i)}" cy="${Y(v)}" r="4" fill="${sr.color}"/>`; });
        if (lastI >= 0) {
          s += `<circle class="dot" cx="${X(lastI)}" cy="${Y(sr.values[lastI])}" r="4" fill="${sr.color}"/>`;
          if (endLabel) s += `<text class="end-label" x="${X(lastI) + 7}" y="${Y(sr.values[lastI]) + 4}">${esc((cfg.axisFmt || compact)(sr.values[lastI]))}</text>`;
        }
      });
    }
    s += `<line class="cross" x1="0" x2="0" y1="${padT}" y2="${padT + ph}" visibility="hidden"/>`;
    s += `<g class="hover-dots"></g><rect x="${padL}" y="0" width="${pw}" height="${H}" fill="transparent" class="hit"/>`;
    s += `</svg>`;
    el.innerHTML = s;

    // Hover / touch tooltip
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
      hd.innerHTML = cfg.type === "line" ? vals.filter((o) => nz(o.v)).map((o) => `<circle class="dot" cx="${X(best)}" cy="${Y(o.v)}" r="5" fill="${o.sr.color}"/>`).join("") : "";
      const fmt = cfg.yFmt || ((v) => num(v));
      let html = `<div class="t-head">${esc((cfg.tipLabels || cfg.labels)[best])}</div>`;
      html += vals.map((o) => `<div class="t-row"><i style="background:${o.sr.color}"></i>${cfg.series.length > 1 ? esc(o.sr.name) + ": " : ""}<b>${nz(o.v) ? fmt(o.v) : "–"}</b></div>`).join("");
      if (stacked) html += `<div class="t-row">Total: <b>${fmt(vals.reduce((a, o) => a + (o.v || 0), 0))}</b></div>`;
      if (cfg.band && nz(cfg.band.lo[best])) html += `<div class="t-row muted">Normal range: ${fmt(cfg.band.lo[best])}–${fmt(cfg.band.hi[best])}</div>`;
      tip.innerHTML = html; tip.hidden = false;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = ev.clientX + 12; if (left + tw > innerWidth - 8) left = ev.clientX - tw - 12;
      tip.style.left = `${Math.max(8, left)}px`;
      tip.style.top = `${Math.max(8, rect.top + 4 - th)}px`;
    };
    const hide = () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); hd.innerHTML = ""; };
    const hit = svg.querySelector(".hit");
    hit.addEventListener("pointermove", show);
    hit.addEventListener("pointerdown", show);
    hit.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); });
    el._hide = hide;
  };
  draw();
  el._lastW = el.clientWidth;
  if (!el._ro) {
    el._ro = new ResizeObserver(() => { if (el.clientWidth !== el._lastW) { el._lastW = el.clientWidth; draw(); } });
    el._ro.observe(el);
  }
}

export function bindCharts() {
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".chart")) $("#tooltip").hidden = true; });
  addEventListener("scroll", () => { $("#tooltip").hidden = true; }, { passive: true });
}

function tableView(cfg) {
  const fmt = cfg.yFmt || ((v) => num(v));
  const head = `<tr><th>${esc(cfg.xName || "Date")}</th>${cfg.series.map((s) => `<th>${esc(s.name)}</th>`).join("")}</tr>`;
  const body = cfg.labels.map((_, i) => i).reverse()
    .filter((i) => cfg.series.some((s) => nz(s.values[i])))
    .map((i) => `<tr><td>${esc((cfg.tipLabels || cfg.labels)[i])}</td>${cfg.series.map((s) => `<td>${nz(s.values[i]) ? fmt(s.values[i]) : "–"}</td>`).join("")}</tr>`).join("");
  return `<details><summary>Show numbers</summary><div class="table-wrap" tabindex="0" role="region" aria-label="${esc(cfg.title || "Chart")}: table of values"><table>${head}${body}</table></div></details>`;
}

// Card with a chart (and a table of the numbers underneath).
export function chartCard(container, title, cfg, note = "") {
  const card = document.createElement("section");
  card.className = "card";
  const legend = cfg.series.length > 1
    ? `<div class="legend" style="margin-bottom:6px">${cfg.series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}</div>` : "";
  card.innerHTML = `<div class="card-head"><h2>${esc(title)}</h2>${cfg.headRight || ""}</div>${legend}<div class="chart-box"></div>${note ? `<p class="note">${note}</p>` : ""}${cfg.noTable ? "" : tableView({ ...cfg, title })}`;
  container.appendChild(card);
  chart(card.querySelector(".chart-box"), { ...cfg, title });
  return card;
}
