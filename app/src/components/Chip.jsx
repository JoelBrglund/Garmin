// Chip = a filled pill; active = chalk. ChipRow scrolls sideways on a phone (no visible scrollbar).
import s from "./Chip.module.css";

export function Chip({ active = false, class: cls = "", children, ...rest }) {
  return <button type="button" class={`${s.chip} ${active ? s.active : ""} ${cls}`} aria-pressed={active} {...rest}>{children}</button>;
}

export const ChipRow = ({ label, children }) => <div class={s.chips} role="group" aria-label={label}>{children}</div>;
