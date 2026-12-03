// Workouts of the selected day, or on a rest day the latest earlier one.
import { ActivityTile } from "../../components/Icon.jsx";
import { fmtDay } from "../../lib/util.js";
import s from "./Workouts.module.css";

function Row({ r }) {
  return (
    <li class={s.row}>
      <ActivityTile type={r.type} />
      <div class={s.text}>
        <div class={s.name}>{r.name}</div>
        {(r.date || r.meta) && <div class={s.meta}>{[r.date && fmtDay(r.date), r.meta].filter(Boolean).join(", ")}</div>}
        {r.detail && <div class={s.meta}>{r.detail}</div>}
      </div>
    </li>
  );
}

export function Workouts({ rows, latest }) {
  return (
    <>
      {rows.length > 0 && <ul class={s.list}>{rows.map((r) => <Row key={r.id} r={r} />)}</ul>}
      {rows.length === 0 && <p class="empty">No workout logged on this day.</p>}
      {latest && <><h3 class={s.sub}>Latest workout</h3><ul class={s.list}><Row r={latest} /></ul></>}
    </>
  );
}
