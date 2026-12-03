// Buttons. Button = the quiet filled pill (was .link-btn); IconButton = a 44 px square for glyph-only actions (needs `label`).
import s from "./Button.module.css";

export function Button({ quick = false, class: cls = "", children, ...rest }) {
  return <button type="button" class={`${s.btn} ${quick ? s.quick : ""} ${cls}`} {...rest}>{children}</button>;
}

export function IconButton({ label, busy = false, children, class: cls = "", ...rest }) {
  return <button type="button" class={`${s.icon} ${busy ? s.busy : ""} ${cls}`} aria-label={label} title={rest.title || label} aria-busy={busy || undefined} {...rest}>{children}</button>;
}
