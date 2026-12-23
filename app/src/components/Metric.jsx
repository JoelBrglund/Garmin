// Metric = one measurement: name and a line about it on the left, the number large on the right, its chart underneath.
import s from "./Metric.module.css";

export function Metric({ title, value, unit, note, children }) {
  return (
    <section class={s.metric}>
      <div class={s.head}>
        <div class={s.text}><h3>{title}</h3>{note && <p class={s.note}>{note}</p>}</div>
        <p class={s.value}>{value}{unit && <small>{unit}</small>}</p>
      </div>
      {children}
    </section>
  );
}
