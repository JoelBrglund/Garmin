// The week at a glance, the one memorable element of the tab: seven columns, today ringed. Each shows the weekday and date,
// a badge for every session (ringed = done, dimmed = skipped) and a bar with the number for the day's cardio load.
// Every column is a button that jumps to its day section below.
import { ActivityBadge } from "../../components/Icon.jsx";
import { SCHEDULE_TYPE } from "../../lib/icons.js";
import s from "./WeekStrip.module.css";

export function WeekStrip({ days, onJump }) {
  return (
    <div class={s.week} role="group" aria-label="Week overview">
      {days.map((d) => (
        <button type="button" key={d.date} class={`${s.day} ${d.today ? s.today : ""}`} aria-label={d.label} aria-current={d.today ? "date" : undefined} onClick={() => onJump(d.date)}>
          <span class={s.name} aria-hidden="true">{d.name}</span>
          <span class={s.num} aria-hidden="true">{d.num}</span>
          <span class={s.badges} aria-hidden="true">
            {d.badges.length
              ? d.badges.map((b, i) => <span key={`${b.kind}-${i}`} class={`${s.badge} ${b.done ? s.done : ""} ${b.skipped ? s.skipped : ""}`}><ActivityBadge type={SCHEDULE_TYPE[b.kind]} /></span>)
              : <span class={s.rest}>Rest</span>}
          </span>
          <span class={s.bar} aria-hidden="true"><i style={{ height: `${d.pct}%` }} /></span>
          <span class={s.load} aria-hidden="true">{d.load || "–"}</span>
        </button>
      ))}
    </div>
  );
}
