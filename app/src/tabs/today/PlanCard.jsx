// Today's plan: the sessions the Schedule planner has for today, as one tappable object that opens the Schedule tab.
import { Card } from "../../components/Card.jsx";
import { ActivityTile } from "../../components/Icon.jsx";
import { SCHEDULE_TYPE } from "../../lib/icons.js";
import { tab } from "../../state/store.js";
import s from "./PlanCard.module.css";

export function PlanCard({ plan }) {
  return (
    <Card raised class={s.card}>
      <button type="button" class={s.btn} onClick={() => { tab.value = "schedule"; }}>
        <span class={s.head}><span class={s.title}>Today's plan</span><span class={s.go}>Open schedule</span></span>
        {plan.items.map((it, i) => (
          <span class={`${s.row} ${it.done ? s.done : ""}`} key={`${it.kind}-${i}`}>
            <ActivityTile type={SCHEDULE_TYPE[it.kind]} />
            <span class={s.name}>{it.title}{it.optional && <span class={s.tag}>Optional</span>}</span>
            <span class={s.meta}>{it.minutes ? `${it.minutes} min` : ""}{it.done && <span class={s.tick}>Done</span>}</span>
          </span>
        ))}
        {plan.line && <span class={s.line}>{plan.line}</span>}
      </button>
    </Card>
  );
}
