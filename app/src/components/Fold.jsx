// Fold = a collapsible card (<details>): the summary shows the title and, optionally, the latest value.
// Which folds are open is remembered while the page is open (by id), so a redraw keeps them as they were.
import { folds } from "./fold-state.js";
import s from "./Fold.module.css";

export function Fold({ id, title, value, class: cls = "", children }) {
  return (
    <details class={`${s.fold} ${cls}`} id={id} open={id ? folds.has(id) : undefined}
      onToggle={(e) => { if (!id) return; if (e.currentTarget.open) folds.add(id); else folds.delete(id); }}>
      <summary><span class={s.title}>{title}</span>{value && <span class={s.value}>{value}</span>}</summary>
      <div class={s.body}>{children}</div>
    </details>
  );
}
