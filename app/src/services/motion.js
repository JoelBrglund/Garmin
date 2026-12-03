// Motion that touches the DOM: the reduced-motion check and the tab change (with a View Transition where the browser has one).
import { reducedMotion } from "../lib/motion.js";
import { tab } from "../state/store.js";

export function goTab(id) {
  if (id === tab.value) return;
  if (!document.startViewTransition || reducedMotion()) { tab.value = id; return; }
  // The callback must finish when the new tab is on screen: Preact renders on the next microtask, so one frame is enough.
  document.startViewTransition(() => { tab.value = id; return new Promise((r) => requestAnimationFrame(() => r())); });
}
