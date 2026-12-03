// HTML string builders shared by the views (no DOM access). Text that comes from Garmin goes through esc().

import { esc, humanize, num } from "./util.js";

const QUALITY = { EXCELLENT: "good", GOOD: "good", FAIR: "warning", POOR: "critical",
  BALANCED: "good", UNBALANCED: "warning", LOW: "serious", ONLY_LOW: "serious", POOR_HRV: "critical" };
export function status(key, text) {
  if (!key) return "";
  return `<span class="status ${QUALITY[String(key).toUpperCase()] || ""}">${esc(text ?? humanize(key))}</span>`;
}

export function rows(list) {
  const items = list.filter(([, v]) => v !== undefined && v !== null && v !== "–" && v !== "");
  if (!items.length) return `<p class="empty">No data.</p>`;
  return `<div class="rows">${items.map(([k, v]) => `<div class="row"><span>${esc(k)}</span><span>${v}</span></div>`).join("")}</div>`;
}

export function tile(label, value, sub = "", extra = "") {
  return `<div class="tile"><div class="label">${esc(label)}</div><div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ""}${extra}</div>`;
}
// Where a value sits against its normal range (lo..hi) on a 0..max scale.
export const gaugeHtml = (value, lo, hi, max, label) => {
  const pct = (v) => `${Math.max(0, Math.min(100, (v / max) * 100)).toFixed(1)}%`;
  return `<div class="gauge" role="img" aria-label="${esc(label)}"><span class="gauge-range" style="left:${pct(lo)};width:${(Math.min(100, (hi / max) * 100) - Math.min(100, (lo / max) * 100)).toFixed(1)}%"></span><span class="gauge-dot" style="left:${pct(value)}"></span></div>
    <div class="gauge-scale"><span>0×</span><span>normal ${lo}–${hi}×</span><span>${max}×</span></div>`;
};
export const meter = (frac, color = "") => `<div class="meter"><span style="width:${Math.max(0, Math.min(1, frac || 0)) * 100}%${color ? `;background:${color}` : ""}"></span></div>`;
// Score bands share colours with the readiness ring.
export const bandColor = (score) => `var(${score >= 70 ? "--good" : score >= 55 ? "--warning" : score >= 40 ? "--serious" : "--critical"})`;

export function stackBar(parts) { // parts: [{label, value, color}]
  const total = parts.reduce((a, p) => a + (p.value || 0), 0);
  if (!total) return "";
  const bar = parts.filter((p) => p.value > 0)
    .map((p) => `<span style="flex:${p.value} 1 0;background:${p.color}" title="${esc(p.label)}"></span>`).join("");
  const legend = parts.map((p) => `<span><i style="background:${p.color}"></i>${esc(p.label)}<b>${p.text ?? num(p.value)}</b></span>`).join("");
  return `<div class="stack">${bar}</div><div class="legend">${legend}</div>`;
}

// Circular gauge: the colour follows the score band, the number is always shown too.
export function ringHtml(score) {
  const R = 52, C = 2 * Math.PI * R, frac = score === null ? 0 : Math.max(0, Math.min(1, score / 100));
  const col = score === null ? "--muted" : score >= 70 ? "--good" : score >= 55 ? "--warning" : score >= 40 ? "--serious" : "--critical";
  return `<div class="ring" style="--ring: var(${col})" role="img" aria-label="Readiness ${score === null ? "not available" : `${score} out of 100`}">
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="ring-track" cx="60" cy="60" r="${R}" stroke-width="11"/>
      <circle class="ring-fg" cx="60" cy="60" r="${R}" stroke-width="11" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}" data-offset="${(C * (1 - frac)).toFixed(1)}"/></svg>
    <span class="ready-score" aria-hidden="true">${score ?? "–"}</span></div>`;
}

export function statusBadge(ts, big = false) {
  return `<span class="status ${ts.tone}${big ? " ts-big" : ""}">${esc(ts.label)}</span>`;
}
