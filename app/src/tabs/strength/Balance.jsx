// Muscle balance: four groups as sets per week over one colour bar, and every single muscle in a fold.
import { Card } from "../../components/Card.jsx";
import { Fold } from "../../components/Fold.jsx";
import { Meter } from "../../components/Meter.jsx";
import { num } from "../../lib/util.js";
import s from "./Balance.module.css";

export function Balance({ model }) {
  return (
    <Card title="Muscle balance" head={<span class="muted small">Sets per week, last 4 weeks</span>}>
      {model.empty ? <p class="empty">No lifting in the last 4 weeks.</p> : (
        <>
          <div class={s.groups}>
            {model.groups.map((g) => (
              <div class={s.group} key={g.key}>
                <span class={s.swatch} style={{ background: `var(${g.color})` }} />
                <span class={s.name}>{g.label}</span>
                <b class={s.num}>{num(g.perWeek, 1)}</b>
              </div>
            ))}
          </div>
          <div class={s.stack} aria-hidden="true">
            {model.groups.filter((g) => g.total > 0).map((g) => <span key={g.key} style={{ flex: `${g.total} 1 0`, background: `var(${g.color})` }} />)}
          </div>
          {model.muscles.length > 0 && (
            <Fold id="str-muscles" title="Every muscle">
              {model.muscles.map((m) => (
                <div class={s.muscle} key={m.key}>
                  <div class={s.top}><span>{m.label}</span><b>{num(m.perWeek, 1)}</b></div>
                  <Meter value={m.share} color={m.color} label={`${m.label}, ${num(m.perWeek, 1)} sets per week`} />
                </div>
              ))}
            </Fold>
          )}
          <p class="note">The main muscle of an exercise counts as a full set and helper muscles as half. A big gap between push and pull, or legs far behind, is worth a look.</p>
        </>
      )}
    </Card>
  );
}
