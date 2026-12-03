// Meter = a thin progress bar (value 0..1, colour from a CSS token). StackBar = one bar split into parts
// ([{ label, value, color: "--s1" }]) with a legend. Both carry the numbers as text for screen readers.
import s from "./Meter.module.css";

export function Meter({ value, color = "--muted", label }) {
  const pct = Math.max(0, Math.min(1, value || 0)) * 100;
  return (
    <div class={s.meter} role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(pct)} aria-label={label}>
      <span style={{ width: `${pct}%`, background: `var(${color})` }} />
    </div>
  );
}

export function StackBar({ parts, format = (v) => String(v) }) {
  const total = parts.reduce((t, p) => t + (p.value || 0), 0) || 1;
  return (
    <>
      <div class={s.stack} aria-hidden="true">
        {parts.filter((p) => p.value > 0).map((p) => <span key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: `var(${p.color})` }} />)}
      </div>
      <div class={s.legend}>
        {parts.map((p) => <span key={p.label}><i style={{ background: `var(${p.color})` }} />{p.label}<b>{format(p.value)}</b></span>)}
      </div>
    </>
  );
}
