// Previous / next day control. dates = the selectable ISO days (ascending); value = the selected one.
import { fmtDay, relDay } from "../lib/util.js";
import s from "./DayPicker.module.css";

export function DayPicker({ dates, value, onChange, labelFn = relDay }) {
  const i = dates.indexOf(value);
  const label = labelFn(value);
  return (
    <div class={s.picker}>
      <button type="button" aria-label="Previous day" disabled={i <= 0} onClick={() => onChange(dates[i - 1])}>‹</button>
      <div class={s.day}>{label}{!/\d/.test(label) && <div class="muted small">{fmtDay(value, { day: "numeric", month: "short", year: "numeric" })}</div>}</div>
      <button type="button" aria-label="Next day" disabled={i < 0 || i >= dates.length - 1} onClick={() => onChange(dates[i + 1])}>›</button>
    </div>
  );
}
