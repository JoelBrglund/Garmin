// DOM helpers used by the views: element lookup, CSS colour tokens, the card/section builders and the day picker.
// render() is a hand-off: the real renderer (views/render.js) is registered at start-up by main.js, so views can ask
// for a redraw without importing the module that imports them.

import { h, setHtml } from "./html.js";
import { fmtDay, relDay } from "./util.js";

export const $ = (sel, root = document) => root.querySelector(sel);

export const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

let renderImpl = null;
export const setRenderer = (fn) => { renderImpl = fn; };
export const render = () => renderImpl();

export function dayPicker(view, dates, current, onChange, labelFn = relDay) {
  const i = dates.indexOf(current);
  const el = document.createElement("div");
  el.className = "daypicker";
  setHtml(el, h`<button aria-label="Previous day" ${i <= 0 ? "disabled" : ""}>‹</button>
    <div class="day">${labelFn(current)}${/\d/.test(labelFn(current)) ? "" : h`<div class="muted small">${fmtDay(current, { day: "numeric", month: "short", year: "numeric" })}</div>`}</div>
    <button aria-label="Next day" ${i >= dates.length - 1 ? "disabled" : ""}>›</button>`);
  const [prev, next] = el.querySelectorAll("button");
  prev.onclick = () => onChange(dates[i - 1]);
  next.onclick = () => onChange(dates[i + 1]);
  view.appendChild(el);
}

export function sectionTitle(view, text) {
  const el = document.createElement("h2");
  el.className = "section-title";
  el.textContent = text;
  view.appendChild(el);
}

export function section(view, html, cls = "card") {
  const el = document.createElement("section");
  el.className = cls;
  setHtml(el, html);
  view.appendChild(el);
  return el;
}
