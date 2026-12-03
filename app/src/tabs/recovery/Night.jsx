// The first card: time asleep as the big numeral, the stage bar under it, score / need figures and Garmin's sentence.
import { Status } from "../../components/StatusDot.jsx";
import { clockLocal, dur, num } from "../../lib/util.js";
import s from "./Night.module.css";

const hhmm = (ms) => { const t = clockLocal(ms); return /^\d:/.test(t) ? `0${t}` : t; };

// 27960 s -> 7h 46m, with the units set small.
export function BigDuration({ sec }) {
  const mins = Math.floor(Math.round(sec) / 60), hh = Math.floor(mins / 60), mm = mins % 60;
  return hh ? <>{hh}<small>h</small> {String(mm).padStart(2, "0")}<small>m</small></> : <>{mm}<small>m</small></>;
}

export function Night({ sleep }) {
  const { total, need, pctOfNeed, score, quality, stages, start, end, note } = sleep;
  return (
    <section class={s.hero} aria-labelledby="rec-asleep-h">
      <h2 id="rec-asleep-h" class={s.kicker}>Time asleep</h2>
      <p class={s.big} data-testid="time-asleep">{total !== null ? <BigDuration sec={total} /> : "–"}</p>
      {start !== null && end !== null && <p class={`${s.when} muted`}>Asleep {hhmm(start)} to {hhmm(end)}</p>}
      {stages.length > 0 && (
        <div class={s.bar} role="img" aria-label={`Sleep stages: ${stages.map((x) => `${x.label} ${dur(x.sec)}`).join(", ")}`}>
          {stages.filter((x) => x.sec > 0).map((x) => <span key={x.key} style={{ flexGrow: x.sec, background: `var(${x.color})` }} />)}
        </div>
      )}
      <dl class={s.figs}>
        <div><dt>Sleep score</dt><dd>{score !== null ? num(score) : "–"}{score !== null && <small>/100</small>}</dd>{quality && <dd class={s.q}><Status value={quality} /></dd>}</div>
        <div><dt>Sleep need</dt><dd>{need !== null ? dur(need) : "–"}</dd></div>
        <div><dt>Need met</dt><dd>{pctOfNeed !== null ? `${num(pctOfNeed)}%` : "–"}</dd></div>
      </dl>
      {note && <p class={s.note}>{note}</p>}
    </section>
  );
}
