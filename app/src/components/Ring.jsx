// Ring = a circle gauge (value 0..100, arc colour from a CSS token) with the children centred inside. Knows nothing about
// Garmin data. The arc sweeps in once per page open when motion is allowed. The whole ring is one image with the given label.
import { useState } from "preact/hooks";
import { reducedMotion } from "../lib/motion.js";
import s from "./Ring.module.css";

let swept = false; // one sweep per page open

export function Ring({ value, color = "--text", label, children }) {
  const pct = Math.max(0, Math.min(100, value || 0));
  const [sweep] = useState(() => !swept && !reducedMotion() && (swept = true));
  return (
    <div class={s.ring} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle class={s.track} cx="50" cy="50" r="45" pathLength="100" />
        {pct > 0 && <circle class={`${s.arc} ${sweep ? s.sweep : ""}`} cx="50" cy="50" r="45" pathLength="100" stroke-dasharray={`${pct} 100`} style={{ stroke: `var(${color})` }} />}
      </svg>
      <div class={s.inner} aria-hidden="true">{children}</div>
    </div>
  );
}
