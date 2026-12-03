// HTML builders shared by the views (no DOM access).
//
// Escaping is automatic. h`...` is a tagged template: every ${value} is escaped with esc() unless it is already HTML,
// i.e. the result of another h`...`, of raw(...) or of joinHtml(...), or an array of such values (arrays are joined with
// nothing in between). So a forgotten esc() cannot happen: plain strings, numbers, null and undefined are text.
//
//   h`<b>${a.activityName}</b>`                     name is escaped
//   h`<ul>${items.map((i) => h`<li>${i}</li>`)}</ul>` nested h`` and arrays are inserted as they are
//   raw("<small> ms</small>")                          only for fixed markup that is not built from data
//
// setHtml(el, html) is the only place that writes innerHTML; it refuses anything that is not an h`` / raw() value.

import { esc, humanize, num } from "./util.js";

class Html {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}
export const isHtml = (v) => v instanceof Html;
export const raw = (s) => new Html(String(s ?? ""));
const part = (v) => (v instanceof Html ? v.s : Array.isArray(v) ? v.map(part).join("") : esc(v));
export const h = (strings, ...vals) => {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += part(vals[i]) + strings[i + 1];
  return new Html(out);
};
// h`` pieces joined with a separator (an array in h`` has no separator; use this for ", " and the like).
export const joinHtml = (list, sep = "") => new Html(list.map(part).join(esc(sep)));
export function setHtml(el, html) {
  if (!(html instanceof Html)) throw new TypeError("setHtml needs h`...` or raw(...), not a plain string");
  el.innerHTML = html.s;
}

const QUALITY = { EXCELLENT: "good", GOOD: "good", FAIR: "warning", POOR: "critical",
  BALANCED: "good", UNBALANCED: "warning", LOW: "serious", ONLY_LOW: "serious", POOR_HRV: "critical" };
export function status(key, text) {
  if (!key) return "";
  return h`<span class="status ${QUALITY[String(key).toUpperCase()] || ""}">${text ?? humanize(key)}</span>`;
}

// The [label, value] pairs that have a value to show (rows() drops the rest).
export const rowItems = (list) => list.filter(([, v]) => v !== undefined && v !== null && v !== "–" && v !== "");
export function rows(list) {
  const items = rowItems(list);
  if (!items.length) return h`<p class="empty">No data.</p>`;
  return h`<div class="rows">${items.map(([k, v]) => h`<div class="row"><span>${k}</span><span>${v}</span></div>`)}</div>`;
}

export function tile(label, value, sub = "", extra = "") {
  return h`<div class="tile"><div class="label">${label}</div><div class="value">${value}</div>${sub ? h`<div class="sub">${sub}</div>` : ""}${extra}</div>`;
}
// Where a value sits against its normal range (lo..hi) on a 0..max scale.
export const gaugeHtml = (value, lo, hi, max, label) => {
  const pct = (v) => `${Math.max(0, Math.min(100, (v / max) * 100)).toFixed(1)}%`;
  return h`<div class="gauge" role="img" aria-label="${label}"><span class="gauge-range" style="left:${pct(lo)};width:${(Math.min(100, (hi / max) * 100) - Math.min(100, (lo / max) * 100)).toFixed(1)}%"></span><span class="gauge-dot" style="left:${pct(value)}"></span></div>
    <div class="gauge-scale"><span>0×</span><span>normal ${lo}–${hi}×</span><span>${max}×</span></div>`;
};
export const meter = (frac, color = "") => h`<div class="meter"><span style="width:${Math.max(0, Math.min(1, frac || 0)) * 100}%${color ? `;background:${color}` : ""}"></span></div>`;
// Score bands share colours with the readiness ring.
export const bandColor = (score) => `var(${score >= 70 ? "--good" : score >= 55 ? "--warning" : score >= 40 ? "--serious" : "--critical"})`;

export function stackBar(parts) { // parts: [{label, value, color, text}]
  const total = parts.reduce((a, p) => a + (p.value || 0), 0);
  if (!total) return "";
  const bar = parts.filter((p) => p.value > 0)
    .map((p) => h`<span style="flex:${p.value} 1 0;background:${p.color}" title="${p.label}"></span>`);
  const legend = parts.map((p) => h`<span><i style="background:${p.color}"></i>${p.label}<b>${p.text ?? num(p.value)}</b></span>`);
  return h`<div class="stack">${bar}</div><div class="legend">${legend}</div>`;
}

// Circular gauge: the colour follows the score band, the number is always shown too.
export const ringColor = (score) => `var(${score === null || score === undefined ? "--muted" : score >= 70 ? "--good" : score >= 55 ? "--warning" : score >= 40 ? "--serious" : "--critical"})`;
export function ringHtml(score) {
  const R = 52, C = 2 * Math.PI * R, frac = score === null ? 0 : Math.max(0, Math.min(1, score / 100));
  return h`<div class="ring" style="--ring: ${ringColor(score)}" role="img" aria-label="Readiness ${score === null ? "not available" : `${score} out of 100`}">
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="ring-track" cx="60" cy="60" r="${R}" stroke-width="11"/>
      <circle class="ring-fg" cx="60" cy="60" r="${R}" stroke-width="11" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}" data-offset="${(C * (1 - frac)).toFixed(1)}"/></svg>
    <span class="ready-score" aria-hidden="true">${score ?? "–"}</span></div>`;
}

export function statusBadge(ts, big = false) {
  return h`<span class="status ${ts.tone}${big ? " ts-big" : ""}">${ts.label}</span>`;
}
