// Pull down at the very top of the page to refresh (touch screens only). It listens passively and never cancels the touch,
// so scrolling is untouched; the answer is the existing refresh status line in the header.
import { useEffect } from "preact/hooks";
import { isPull } from "../lib/motion.js";
import { refresh } from "../services/refresh.js";
import { sheet } from "../state/store.js";

export function PullToRefresh() {
  useEffect(() => {
    let from = null;
    const down = (e) => { from = e.touches.length === 1 && scrollY <= 0 && !sheet.value ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; };
    const up = (e) => {
      const t = e.changedTouches[0];
      if (from && isPull({ dx: t.clientX - from.x, dy: t.clientY - from.y })) refresh();
      from = null;
    };
    addEventListener("touchstart", down, { passive: true });
    addEventListener("touchend", up, { passive: true });
    return () => { removeEventListener("touchstart", down); removeEventListener("touchend", up); };
  }, []);
  return null;
}
