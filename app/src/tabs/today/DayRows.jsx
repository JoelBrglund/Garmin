// The day's workouts and, for today, the sessions still planned: badge, name, one line of numbers, time on the right.
import { ActivityTile } from "../../components/Icon.jsx";
import { SCHEDULE_TYPE } from "../../lib/icons.js";
import { dur } from "../../lib/util.js";
import s from "./DayRows.module.css";

const Row = ({ type, name, detail, time }) => (
  <li class={s.row}>
    <ActivityTile type={type} />
    <div class={s.text}><b>{name}</b>{detail && <span>{detail}</span>}</div>
    <span class={s.time}>{time}</span>
  </li>
);

export function DayRows({ rows, plan, latest }) {
  const items = plan?.items || [];
  return (
    <>
      {rows.length + items.length > 0
        ? <ul class={s.list}>
          {rows.map((r) => <Row key={r.id} {...r} />)}
          {items.map((it, i) => <Row key={`${it.kind}-${i}`} type={SCHEDULE_TYPE[it.kind]} name={it.title} detail={it.done ? "Done" : it.optional ? "Optional" : "Planned"} time={it.minutes ? dur(it.minutes * 60) : ""} />)}
        </ul>
        : <p class="empty">No workout logged on this day.</p>}
      {plan?.line && <p class="note">{plan.line}</p>}
      {latest && <><h3 class={s.latest}>Latest workout</h3><ul class={s.list}><Row {...latest} /></ul></>}
    </>
  );
}
