// A figure that counts up from 0 once per page open (the first batch of CountUps to appear), then never again,
// so day changes and re-renders do not replay it. Plain numbers only; "7:30" or "–" show as they are.
import { useLayoutEffect, useRef } from "preact/hooks";
import { countText, MOTION_MS, reducedMotion } from "../lib/motion.js";

let first = null; // null = nothing shown yet, true = the opening frame, false = over
const claim = () => {
  if (first === null) { first = true; requestAnimationFrame(() => { first = false; }); }
  return first;
};

export function CountUp({ value }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const node = ref.current?.firstChild;
    if (!node || reducedMotion() || !claim()) return;
    const text = String(value);
    let raf, t0;
    const step = (t) => {
      t0 ??= t;
      const p = (t - t0) / MOTION_MS;
      node.data = countText(text, p);
      if (p < 1) raf = requestAnimationFrame(step); else node.data = text;
    };
    node.data = countText(text, 0);
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); node.data = text; };
  }, []);
  return <span ref={ref}>{String(value)}</span>;
}
