// The last nights as bars from bedtime to wake time, with the sleep score and the date under each. Pressing one picks that night
// (left and right arrow keys too). White = the picked night, amber = a score below the usual range.
// All 14 fit side by side, so one is narrower than 44 px; the day buttons and swiping pick a night as well.
import { useRef } from "preact/hooks";
import { fmtDay } from "../../lib/util.js";
import { nightSpan } from "./model.js";
import s from "./NightStrip.module.css";

const LINES = [[24, "00:00"], [30, "06:00"]];

export function NightStrip({ nights, value, onChange }) {
  const ref = useRef(null);
  if (nights.length < 2) return null;
  const span = nightSpan(nights);
  const at = (h) => ((h - span.from) / (span.to - span.from)) * 100;
  const stop = nights.some((x) => x.date === value) ? value : nights[nights.length - 1].date;
  const key = (e, i) => {
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: nights.length - 1 }[e.key];
    if (to === undefined || !nights[to]) return;
    e.preventDefault();
    onChange(nights[to].date);
    ref.current.querySelectorAll("button")[to].focus();
  };
  return (
    <div class={s.strip}>
      {span && <div class={s.lines} aria-hidden="true">{LINES.map(([h, text]) => <i key={h} style={{ top: `${at(h)}%` }}><span>{text}</span></i>)}</div>}
      <div class={s.nights} ref={ref} role="group" aria-label={`Sleep score, last ${nights.length} nights`} data-noswipe>
        {nights.map((x, i) => (
          <button
            type="button" key={x.date} class={`${s.night} ${x.tone === "warning" ? s.low : ""}`} aria-label={x.label} aria-pressed={x.date === value}
            tabIndex={x.date === stop ? 0 : -1} onClick={() => onChange(x.date)} onKeyDown={(e) => key(e, i)}
          >
            {span && <span class={s.plot} aria-hidden="true">{x.bed !== null && <i style={{ top: `${at(x.bed)}%`, height: `${at(x.wake) - at(x.bed)}%` }} />}</span>}
            <b aria-hidden="true">{x.score === null ? "–" : Math.round(x.score)}</b>
            <span class={s.date} aria-hidden="true">{fmtDay(x.date, { day: "numeric" })}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
