// The body of the activity detail sheet: when and where, the four key numbers large, then the sections of sheetModel().
// Heart rate zones are horizontal bars (time and share). Strength lists its exercises. "More details" holds every other field.
import { Meter } from "../../components/Meter.jsx";
import { Rows } from "../../components/Rows.jsx";
import s from "./ActivitySheet.module.css";

function Zones({ title, zones }) {
  return (
    <div class={s.zones}>
      <h4>{title}</h4>
      {zones.map((z) => (
        <div class={s.zone} key={z.zone}>
          <div class={s.zoneTop}>
            <span>Zone {z.zone}{z.range && <small class="muted"> {z.range}</small>}</span>
            <span><b>{z.time}</b><small class="muted"> {z.percent}</small></span>
          </div>
          <Meter value={z.share} color={`--o${z.zone}`} label={`Zone ${z.zone}, ${z.percent} of the session`} />
        </div>
      ))}
    </div>
  );
}

function Strength({ m }) {
  return (
    <section class={s.section}>
      <h3>{m.title}</h3>
      {m.rows.length > 0 && <Rows items={m.rows.map(([label, value]) => ({ label, value }))} />}
      {m.exercises.length > 0 && (
        <ul class={s.exercises}>
          {m.exercises.map((ex, i) => (
            <li key={`${ex.name}-${i}`}><b>{ex.name}</b>
              <span>{ex.sets.map((x, k) => <span key={k} class={x.warmup ? "muted" : undefined}>{k ? ", " : ""}{x.text}</span>)}</span>
            </li>
          ))}
        </ul>
      )}
      {m.source === "hevy" && m.exercises.some((ex) => ex.sets.some((x) => x.warmup)) && <p class="note">Warm-up sets are grey.</p>}
    </section>
  );
}

export function ActivitySheet({ m }) {
  return (
    <div class={s.body}>
      <p class={`${s.where} muted`}>{m.where}</p>
      {m.key.length > 0 && (
        <div class={s.key}>
          {m.key.map((c) => <div class={s.keyCell} key={c.label}><b>{c.value}{c.unit && <small>{c.unit}</small>}</b><span>{c.label}</span></div>)}
        </div>
      )}
      {m.strength && <Strength m={m.strength} />}
      {m.sections.map((sec) => (
        <section class={s.section} key={sec.title}>
          <h3>{sec.title}</h3>
          {sec.rows.length > 0 && <Rows items={sec.rows.map(([label, value]) => ({ label, value }))} />}
          {sec.zones && <Zones title={sec.zoneTitle} zones={sec.zones} />}
        </section>
      ))}
      {m.other.length > 0 && (
        <details class={s.more}>
          <summary>More details ({m.other.length})</summary>
          <Rows items={m.other.map(([label, value]) => ({ label, value }))} />
        </details>
      )}
    </div>
  );
}
