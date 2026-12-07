// The strip of recent nights: one button per night, sleep score as a numeral over a column, coloured by the sleep status
// (green in range, amber below, grey above). Pressing a button picks that night (the same signal as the day picker).
// Left and right arrows move to the next night; the strip scrolls sideways when it does not fit.
import { useEffect, useRef } from "preact/hooks";
import { fmtDay } from "../../lib/util.js";
import s from "./NightStrip.module.css";

const COLUMN = 30; // px of column height at score 100

export function NightStrip({ nights, value, onChange }) {
  const ref = useRef(null);
  // Keep the picked night in view without moving the page (scrollIntoView would scroll it too).
  useEffect(() => {
    const box = ref.current, on = box && box.querySelector('[aria-pressed="true"]');
    if (!on) { if (box) box.scrollLeft = box.scrollWidth; return; }
    box.scrollLeft = Math.min(Math.max(box.scrollLeft, on.offsetLeft + on.offsetWidth - box.clientWidth), on.offsetLeft);
  }, [value, nights]);
  if (nights.length < 2) return null;
  const stop = nights.some((x) => x.date === value) ? value : null;
  const key = (e, i) => {
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: nights.length - 1 }[e.key];
    if (to === undefined || !nights[to]) return;
    e.preventDefault();
    onChange(nights[to].date);
    ref.current.querySelectorAll("button")[to].focus();
  };
  return (
    <div class={s.strip} ref={ref} role="group" aria-label={`Sleep score, last ${nights.length} nights`} data-noswipe>
      {nights.map((x, i) => (
        <button
          type="button" key={x.date} class={`${s.cell} ${s[x.tone]}`} aria-label={x.label} aria-pressed={x.date === value}
          tabIndex={x.date === (stop || nights[nights.length - 1].date) ? 0 : -1} onClick={() => onChange(x.date)} onKeyDown={(e) => key(e, i)}
        >
          <span class={s.score} aria-hidden="true">{x.score === null ? "–" : Math.round(x.score)}</span>
          <span class={s.col} aria-hidden="true"><i style={{ height: `${x.score === null ? 3 : Math.max(3, (x.score / 100) * COLUMN)}px` }} /></span>
          <span class={s.day} aria-hidden="true">{fmtDay(x.date, { day: "numeric" })}</span>
        </button>
      ))}
    </div>
  );
}
