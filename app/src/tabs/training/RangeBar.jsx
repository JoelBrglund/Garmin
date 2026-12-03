// A bar with a shaded "usual range": the fill is the value, the band behind it is where it normally sits.
// The band is drawn as a lighter stretch of the track and two ticks, so it reads without colour. Value and band are fractions of `max`.
import s from "./RangeBar.module.css";

const pct = (v) => `${Math.max(0, Math.min(1, v)) * 100}%`;

export function RangeBar({ value, lo, hi, max = 1, color = "--s1", label }) {
  const l = lo / max, h = hi / max;
  return (
    <div class={s.track} role="img" aria-label={label}>
      <span class={s.band} style={{ left: pct(l), width: pct(h - l) }} />
      <span class={s.fill} style={{ width: pct(value / max), background: `var(${color})` }} />
      <i class={s.tick} style={{ left: pct(l) }} /><i class={s.tick} style={{ left: pct(h) }} />
    </div>
  );
}
