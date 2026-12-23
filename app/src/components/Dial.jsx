// Dial = a 270 degree gauge from 0 to 100 with zones. The zone that holds the value is drawn in the bright field colour, the others are
// faint, and a white marker sits at the value. Children are centred inside. Knows nothing about Garmin data.
// zones = the inner limits (40 and 70 give three zones). value null = no marker. The whole dial is one image with the given label.
import { useState } from "preact/hooks";
import { reducedMotion } from "../lib/motion.js";
import s from "./Dial.module.css";

const SIZE = 216, MID = SIZE / 2, R = 95, GAP = 1.6; // GAP in degrees, on each side of a limit
const angle = (v) => v * 2.7 - 135; // 0 points down left, 50 straight up, 100 down right
const point = (deg) => { const a = ((deg - 90) * Math.PI) / 180; return `${(MID + R * Math.cos(a)).toFixed(1)} ${(MID + R * Math.sin(a)).toFixed(1)}`; };
const arc = (from, to) => `M${point(from)}A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${point(to)}`;

let swept = false; // the marker travels to its place once per page open

export function Dial({ value, zones, label, children }) {
  const v = value === null ? null : Math.max(0, Math.min(100, value));
  const limits = [0, ...zones, 100];
  const [sweep] = useState(() => !swept && !reducedMotion() && (swept = true));
  return (
    <div class={s.dial} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        {limits.slice(1).map((hi, i) => {
          const lo = limits[i], on = v !== null && v >= lo && (v < hi || hi === 100);
          return <path key={hi} class={on ? s.on : s.zone} d={arc(angle(lo) + (lo ? GAP : 0), angle(hi) - (hi < 100 ? GAP : 0))} />;
        })}
        {v !== null && <g class={`${s.hand} ${sweep ? s.sweep : ""}`} style={{ transform: `rotate(${angle(v)}deg)` }}><circle cx={MID} cy={MID - R} r="13" /></g>}
      </svg>
      <div class={s.inner} aria-hidden="true">{children}</div>
    </div>
  );
}
