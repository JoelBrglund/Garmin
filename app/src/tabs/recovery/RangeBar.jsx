// A range indicator: where a reading sits against the person's own usual range. Not a score: the shaded part is
// the usual range (the middle half of the bar) and the dot is the reading. The numbers under the bar are the range ends.
import s from "./RangeBar.module.css";

export function RangeBar({ scale, low, high, unit, label, color = "--s1" }) {
  if (!scale) return null;
  const pct = (v) => `${(v * 100).toFixed(2)}%`;
  return (
    <div class={s.wrap} role="img" aria-label={label}>
      <div class={s.track}>
        <span class={s.band} style={{ left: pct(scale.lo), width: pct(scale.hi - scale.lo), background: `var(${color})` }} />
        <span class={s.dot} style={{ left: pct(scale.pos) }} />
      </div>
      <div class={s.ends} aria-hidden="true">
        <span style={{ left: pct(scale.lo) }}>{Math.round(low)}</span>
        <span style={{ left: pct(scale.hi) }}>{Math.round(high)}<small> {unit}</small></span>
      </div>
    </div>
  );
}
