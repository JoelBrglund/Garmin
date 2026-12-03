// Pure helpers for motion and touch: count-up text, where a sheet opens from, swipe and pull detection. No DOM.

export const MOTION_MS = 250; // every animation in the app is at most this long

/** True when the person asked for less motion. Read at call time, never at import. */
export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The text of a plain number ("62", "5.4") at progress p (0 to 1), same decimals as the final text. Anything else (times, dashes) comes back unchanged. */
export function countText(text, p) {
  if (!/^\d+(\.\d+)?$/.test(text)) return text;
  const decimals = (text.split(".")[1] || "").length;
  const eased = 1 - (1 - Math.min(1, Math.max(0, p))) ** 3;
  return (Number(text) * eased).toFixed(decimals);
}

/** Start transform of a sheet card that opens from the tapped row: move and scale the card so it begins on the row. null when there is no usable row. */
export function sheetFrom(row, card, viewportH) {
  if (!row || !row.width || !row.height || row.bottom < 0 || row.top > viewportH) return null;
  return {
    x: Math.round(row.left + row.width / 2 - (card.left + card.width / 2)),
    y: Math.round(row.top + row.height / 2 - (card.top + card.height / 2)),
    sx: Math.max(0.5, Math.min(1, row.width / card.width)),
    sy: Math.max(0.2, Math.min(1, row.height / card.height)),
  };
}

/** A finished horizontal swipe: -1 for a swipe left (next day), 1 for right (previous day), 0 for anything else, such as a vertical scroll. */
export function swipeDir({ dx, dy, ms }) {
  if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2 || ms > 700) return 0;
  return dx < 0 ? -1 : 1;
}

export const PULL_DISTANCE = 80;
/** A pull down from the top of the page that is long enough and mostly vertical. */
export const isPull = ({ dx, dy }) => dy >= PULL_DISTANCE && dy > Math.abs(dx) * 1.5;
