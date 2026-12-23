// The closed state of a fitness fold: name and trend on the left, a small line of the last readings, the value on the right.
import { Spark } from "./Spark.jsx";
import s from "./FitnessRow.module.css";

export function FitnessRow({ t }) {
  const tr = t.trend;
  const notes = [tr && (tr.word || tr.rest), ...t.notes].filter(Boolean).join(", ");
  return (
    <span class={s.wrap} data-testid="fitness-row">
      <span class={s.row}>
        <span class={s.text}><b>{t.label}</b>{notes && <span class={tr?.level === "warning" ? s.down : ""}>{notes}</span>}</span>
        <Spark spark={t.spark} />
        <span class={s.value}>{t.value}<small>{t.unit}</small></span>
      </span>
    </span>
  );
}
