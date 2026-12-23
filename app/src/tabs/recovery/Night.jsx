// The field of the Recovery tab: time asleep, the score in words, and the night as one bar split into its stages.
import { dur } from "../../lib/util.js";
import { scoreLine } from "./model.js";
import s from "./Night.module.css";

// 27960 s -> 7h 46m, with the units set small.
export function BigDuration({ sec }) {
  const mins = Math.floor(Math.round(sec) / 60), hh = Math.floor(mins / 60), mm = mins % 60;
  return hh ? <>{hh}<small>h</small> {String(mm).padStart(2, "0")}<small>m</small></> : <>{mm}<small>m</small></>;
}

export function Night({ sleep }) {
  const { total, stages, note } = sleep;
  return (
    <section aria-label="Sleep">
      <p class={s.big} data-testid="time-asleep"><span class="sr-only">Time asleep </span>{total !== null ? <BigDuration sec={total} /> : "–"}</p>
      <p class={s.say}>{[scoreLine(sleep), note].filter(Boolean).join(" ")}</p>
      {stages.length > 0 && (
        <>
          <div class={s.bar} aria-hidden="true">{stages.filter((x) => x.sec > 0).map((x) => <span key={x.key} style={{ flexGrow: x.sec, background: `var(${x.color})` }} />)}</div>
          <dl class={s.stages}>
            {stages.map((x) => <div key={x.key}><dt><i style={{ background: `var(${x.color})` }} />{x.label}</dt><dd>{dur(x.sec)}</dd><dd class={s.share}>{x.share}%</dd></div>)}
          </dl>
        </>
      )}
    </section>
  );
}
