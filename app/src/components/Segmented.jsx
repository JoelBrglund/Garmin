// Segmented control: one choice out of a few (a range such as 7 / 30 / 90 days). options = [{ value, label }].
import s from "./Segmented.module.css";

export function Segmented({ label, options, value, onChange }) {
  return (
    <div class={s.seg} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" class={`${s.btn} ${o.value === value ? s.active : ""}`} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}
