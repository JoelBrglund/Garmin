// Previous / next day control. dates = the selectable ISO days (ascending); value = the selected one.
import { useEffect, useRef } from "preact/hooks";
import { swipeDir } from "../lib/motion.js";
import { fmtDay, relDay } from "../lib/util.js";
import s from "./DayPicker.module.css";

// Not a swipe: charts, tables, form fields, and anything that scrolls sideways keep their own touch.
const OWN_TOUCH = "canvas, .u-over, table, input, select, textarea, [data-noswipe]";
function scrollsSideways(el, stop) {
  for (; el && el !== stop; el = el.parentElement) {
    const o = getComputedStyle(el).overflowX;
    if ((o === "auto" || o === "scroll") && el.scrollWidth > el.clientWidth) return true;
  }
  return false;
}

// Swipe left or right anywhere in the tab (the <main> around the picker) to change day. Listeners are passive and never
// cancel the touch, so vertical scrolling is untouched; the buttons stay for keyboard and screen reader users.
function useSwipeDays(ref, go) {
  const goRef = useRef(go);
  goRef.current = go;
  useEffect(() => {
    const view = ref.current?.closest("main");
    if (!view) return;
    let start = null;
    const down = (e) => {
      const t = e.touches[0];
      start = e.touches.length === 1 && !e.target.closest(OWN_TOUCH) && !scrollsSideways(e.target, view) ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
    };
    const up = (e) => {
      const t = e.changedTouches[0];
      const dir = start && swipeDir({ dx: t.clientX - start.x, dy: t.clientY - start.y, ms: Date.now() - start.at });
      start = null;
      if (dir) goRef.current(-dir); // swipe left (-1) = next day (+1)
    };
    view.addEventListener("touchstart", down, { passive: true });
    view.addEventListener("touchend", up, { passive: true });
    return () => { view.removeEventListener("touchstart", down); view.removeEventListener("touchend", up); };
  }, []);
}

export function DayPicker({ dates, value, onChange, labelFn = relDay }) {
  const i = dates.indexOf(value);
  const label = labelFn(value);
  const ref = useRef(null);
  useSwipeDays(ref, (step) => { const to = dates[i + step]; if (to) onChange(to); });
  return (
    <div class={s.picker} ref={ref}>
      <button type="button" aria-label="Previous day" disabled={i <= 0} onClick={() => onChange(dates[i - 1])}>‹</button>
      <div class={s.day}>{label}{!/\d/.test(label) && <div class="muted small">{fmtDay(value, { day: "numeric", month: "short", year: "numeric" })}</div>}</div>
      <button type="button" aria-label="Next day" disabled={i < 0 || i >= dates.length - 1} onClick={() => onChange(dates[i + 1])}>›</button>
    </div>
  );
}
