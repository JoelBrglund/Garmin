// Open state of the folds, by id, for as long as the page is open. (Pure module so a test can use it.)
export const folds = new Set();

/** Opens the fold with this id and scrolls to it (instantly for people who prefer reduced motion). False if it does not exist. */
export function openFold(id) {
  const el = document.getElementById(id);
  if (!el || el.tagName !== "DETAILS") return false;
  el.open = true;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  el.querySelector("summary").focus({ preventScroll: true });
  return true;
}
