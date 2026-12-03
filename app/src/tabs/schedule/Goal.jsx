// Goal choice (Improve / Maintain / Recover), the sentence for the chosen goal, and the "Switch to X" line when the
// suggestion differs. A small dot on a goal marks the one suggested right now.
import { Button } from "../../components/Button.jsx";
import { Segmented } from "../../components/Segmented.jsx";
import { SCH } from "../../lib/config.js";
import { setGoal } from "../../lib/schedule-actions.js";
import { edit } from "./state.js";
import s from "./Goal.module.css";

export function Goal({ goal, suggestedGoal, suggestion }) {
  const options = Object.entries(SCH.goals).map(([k, g]) => ({
    value: k,
    label: <>{g.label}{k === suggestedGoal && <span class={s.dot} role="img" aria-label="suggested right now" title="Suggested right now" />}</>,
  }));
  return (
    <div class={s.goal}>
      <Segmented label="Training goal" options={options} value={goal} onChange={(v) => edit(() => setGoal(v))} />
      <p class={`note ${s.sentence}`}>{SCH.text[goal]}</p>
      {suggestion && (
        <p class={`note ${s.suggest}`}>
          Suggested now: <b>{suggestion.label}</b>. {suggestion.reason}{" "}
          <Button class={s.switch} onClick={() => edit(() => setGoal(suggestion.goal))}>Switch to {suggestion.label}</Button>
        </p>
      )}
    </div>
  );
}
