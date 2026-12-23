// The field of the Today tab: the readiness dial with the four facts around it, then the advice as one large sentence.
// Each fact is a button that opens the tab with more about it.
import { CountUp } from "../../components/CountUp.jsx";
import { DayPicker } from "../../components/DayPicker.jsx";
import { Dial } from "../../components/Dial.jsx";
import { goTab } from "../../services/motion.js";
import { localToday } from "../../lib/util.js";
import { splitVerdict } from "./model.js";
import s from "./Verdict.module.css";

const ZONES = [40, 70]; // the same limits as the readiness level (fetch/calc_config.py)

const Fact = ({ r }) => (
  <button type="button" class={`${s.fact} ${r.level === "warning" ? s.off : ""}`} aria-label={`${r.name}. See ${r.kind === "load" ? "training" : "recovery"}`} onClick={() => goTab(r.kind === "load" ? "training" : "recovery")}>
    <span>{r.label}</span><b>{r.value}</b><span class={s.status}>{r.status}</span>
  </button>
);

export function Verdict({ verdict, facts, dates, value, onChange }) {
  const { level, score, word } = verdict;
  const { say, why } = splitVerdict(verdict.text, value < localToday());
  const digits = String(score ?? "").length;
  return (
    <>
      <div class={s.around}>
        <div class={s.facts}>{facts.slice(0, 2).map((r) => <Fact key={r.kind} r={r} />)}</div>
        <DayPicker dates={dates} value={value} onChange={onChange}>
          <Dial value={score} zones={ZONES} label={score === null ? word : `Readiness ${score} out of 100, ${level}`}>
            {score === null ? <span class={s.word}>{word}</span> : <span class={`${s.score} ${digits > 2 ? s.long : ""}`}><CountUp value={score} /></span>}
          </Dial>
        </DayPicker>
        <div class={s.facts}>{facts.slice(2).map((r) => <Fact key={r.kind} r={r} />)}</div>
      </div>
      <p class={s.say}>{say}</p>
      {why && <p class={s.why}>{why}</p>}
    </>
  );
}
