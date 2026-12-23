// The field of the Training tab: this week's cardio load against the usual (summary.training.load.ratio), where that sits in the
// usual range, and the total load of the last eight weeks split by sport. The status word itself is the header's title (model.js trainingHead).
import { fmtDay, num } from "../../lib/util.js";
import { RATIO_BAND } from "./model.js";
import s from "./Answer.module.css";

const at = (v) => `${Math.max(0, Math.min(100, (v / RATIO_BAND.max) * 100))}%`;

function Scale({ ratio }) {
  const { lo, hi } = RATIO_BAND;
  return (
    <div class={s.scale} role="img" aria-label={`Cardio load ratio ${num(ratio, 2)}. The usual range is ${lo} to ${hi}.`}>
      <div class={s.track}><i class={s.band} style={{ left: at(lo), width: at(hi - lo) }} /><i class={s.mark} style={{ left: at(ratio) }} /></div>
      <span style={{ left: at(lo) }}>{lo}</span><span style={{ left: at(hi) }}>{hi}</span>
    </div>
  );
}

const dayMonth = (d) => fmtDay(d, { day: "numeric", month: "numeric" });

function Weeks({ model }) {
  return (
    <section>
      <h2 class={s.title}>Total load per week</h2>
      <ol class={s.weeks}>
        {model.weeks.map((w) => (
          <li key={w.date}>
            <span class="sr-only">Week of {fmtDay(w.date)}: load {num(w.load)}{w.parts.length ? `, ${w.parts.map((p) => `${p.label} ${num(p.load)}`).join(", ")}` : ""}</span>
            <b aria-hidden="true">{num(w.load)}</b>
            <span class={s.stack} aria-hidden="true" style={{ height: `${(w.load / model.max) * 9.5}rem` }}>{w.parts.map((p) => <i key={p.color} style={{ flexGrow: p.load, background: `var(${p.color})` }} />)}</span>
            <small aria-hidden="true">{dayMonth(w.date)}</small>
          </li>
        ))}
      </ol>
      <p class={s.legend} aria-hidden="true">{model.sports.map(([color, label]) => <span key={color}><i style={{ background: `var(${color})` }} />{label}</span>)}</p>
    </section>
  );
}

export function Answer({ verdict, load, ready, weeks }) {
  const ratio = load?.ratio ?? null;
  if (!verdict && ratio === null && !weeks) return <p class={s.none}>Your training status and load appear here after a few weeks of workouts.</p>;
  return (
    <div data-testid="answer">
      {ratio !== null && (
        <>
          <p class={s.big} data-testid="answer-ratio">{ratio.toFixed(2)}<small>×<span class="sr-only"> usual cardio load</span></small></p>
          <p class={s.text}><b>{ready.text}.</b> Cardio load against your usual week{load.last7Cardio !== null && load.avgCardio !== null ? `: ${load.last7Cardio} in the last 7 days, ${load.avgCardio} is usual` : ""}.</p>
          <Scale ratio={ratio} />
        </>
      )}
      {weeks && <Weeks model={weeks} />}
    </div>
  );
}
