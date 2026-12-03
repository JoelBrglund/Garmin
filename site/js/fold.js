// Collapsible cards for the Fitness tab: a <details> card whose summary shows the title and the latest value.
// Which cards are open is remembered while the page is open, so changing the range (which redraws the tab) keeps them as they were.

import { h, setHtml } from "./html.js";

export const folds = { open: new Set(), seeded: false };

/** Creates the card, appends it to container and returns { el, body }; the caller fills body (a div) with h`` markup. */
export function foldCard(container, { id, title, value }) {
  const el = document.createElement("details");
  el.className = "card fold";
  el.id = id;
  el.open = folds.open.has(id);
  setHtml(el, h`<summary><span class="fold-title">${title}</span>${value ? h`<span class="fold-value">${value}</span>` : ""}</summary><div class="fold-body"></div>`);
  el.addEventListener("toggle", () => { if (el.open) folds.open.add(id); else folds.open.delete(id); });
  container.appendChild(el);
  return { el, body: el.querySelector(".fold-body") };
}

/** Opens the card with this id and scrolls to it (instantly when the person prefers reduced motion). Returns false if it does not exist. */
export function openFold(id) {
  const el = document.getElementById(id);
  if (!el || !el.classList.contains("fold")) return false;
  el.open = true;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  el.querySelector("summary").focus({ preventScroll: true });
  return true;
}
