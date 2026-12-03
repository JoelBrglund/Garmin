// Rows: a flush list divided by hairlines. items = [{ label, value }] (value may be any vnode).
import s from "./Rows.module.css";

export function Rows({ items }) {
  return <div class={s.rows}>{items.map((r) => <div class={s.row} key={r.label}><span>{r.label}</span><span>{r.value}</span></div>)}</div>;
}
