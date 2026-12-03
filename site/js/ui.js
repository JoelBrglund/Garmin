// DOM helpers used by the views: element lookup, CSS colour tokens, the card/section builders and the day picker.
// render() is a hand-off: the real renderer (views/render.js) is registered at start-up by main.js, so views can ask
// for a redraw without importing the module that imports them.

import { esc, fmtDay, relDay } from "./util.js";

export const $ = (sel, root = document) => root.querySelector(sel);

export const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

let renderImpl = null;
export const setRenderer = (fn) => { renderImpl = fn; };
export const render = () => renderImpl();

export function dayPicker(view, dates, current, onChange, labelFn = relDay) {
  const i = dates.indexOf(current);
  const el = document.createElement("div");
  el.className = "daypicker";
  el.innerHTML = `<button aria-label="Previous day" ${i <= 0 ? "disabled" : ""}>‹</button>
    <div class="day">${esc(labelFn(current))}${/\d/.test(labelFn(current)) ? "" : `<div class="muted small">${esc(fmtDay(current, { day: "numeric", month: "short", year: "numeric" }))}</div>`}</div>
    <button aria-label="Next day" ${i >= dates.length - 1 ? "disabled" : ""}>›</button>`;
  const [prev, next] = el.querySelectorAll("button");
  prev.onclick = () => onChange(dates[i - 1]);
  next.onclick = () => onChange(dates[i + 1]);
  view.appendChild(el);
}

export function sectionTitle(view, text) {
  const h = document.createElement("h2");
  h.className = "section-title";
  h.textContent = text;
  view.appendChild(h);
}

export function section(view, html, cls = "card") {
  const el = document.createElement("section");
  el.className = cls;
  el.innerHTML = html;
  view.appendChild(el);
  return el;
}
