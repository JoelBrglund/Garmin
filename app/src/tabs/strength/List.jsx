// A list of label and value rows that wraps instead of squeezing (the shared Rows overflows at 320 px and 200 % text
// when a label or value has long words, such as exercise names). Items = [{ label, value }]; value may be any vnode.
import s from "./List.module.css";

export const List = ({ items }) => <div class={s.list}>{items.map((r) => <div class={s.item} key={r.label}><span class={s.itemLabel}>{r.label}</span><span class={s.itemValue}>{r.value}</span></div>)}</div>;
