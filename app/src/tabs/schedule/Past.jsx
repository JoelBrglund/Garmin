// Last 7 days: what was planned against what Garmin (or a tick) shows. A missed row can be skipped, ticked (climbing) or caught up.
import { Button } from "../../components/Button.jsx";
import { Fold } from "../../components/Fold.jsx";
import { ActivityBadge } from "../../components/Icon.jsx";
import { SCHEDULE_TYPE } from "../../lib/icons.js";
import { catchUp, toggleDone, toggleSkip } from "../../lib/schedule-actions.js";
import { LengthPicker, StatusChip } from "./Session.jsx";
import { edit } from "../../state/plan.js";
import s from "./Past.module.css";

export function Past({ model }) {
  return (
    <Fold id="sched-past" title="Last 7 days" value={model.summary || undefined}>
      {model.rows.length === 0 && <p class="empty">Nothing was planned.</p>}
      {model.rows.map((r) => (
        <div class={s.row} key={r.id}>
          <span class={s.badge} aria-hidden="true"><ActivityBadge type={SCHEDULE_TYPE[r.kind]} /></span>
          <span class={s.name}><b>{r.label}</b> <span class="muted small">{r.dateText}</span></span>
          <StatusChip state={r.status} text={r.statusText} full />
          {r.climbLen !== null && <LengthPicker id={r.id} minutes={r.climbLen} />}
          {r.canSkip && <Button class={s.act} onClick={() => edit(() => toggleSkip(r.id))}>Skip</Button>}
          {r.canTick && <Button class={s.act} onClick={() => edit(() => toggleDone(r.id))}>Mark done</Button>}
          {r.catchUp && <Button class={s.act} onClick={() => edit(() => catchUp(r.id, r.kind, r.catchUp.to))}>{r.catchUp.label}</Button>}
        </div>
      ))}
    </Fold>
  );
}
