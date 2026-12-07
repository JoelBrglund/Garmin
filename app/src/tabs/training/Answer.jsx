// The first thing on the tab: the status verdict and one poster number, this week's load against the usual (summary.training.load.ratio).
// The word under the number (Ready, Building, Overdoing it) comes from `readiness()` in model.js. It is the one big moment of the screen.
import { StatusDot } from "../../components/StatusDot.jsx";
import s from "./Answer.module.css";

export function Answer({ verdict, load, ready }) {
  if (!verdict && load?.ratio == null) return null;
  return (
    <section class={s.answer} aria-label="Training answer" data-testid="answer">
      {verdict && (
        <div class={s.verdict}>
          <StatusDot level={verdict.level} big>{verdict.label}</StatusDot>
          {verdict.reason && <p class={s.reason}>{verdict.reason}</p>}
          <p class={`${s.fine} small muted`}>{verdict.line ? `Estimate. ${verdict.line}` : "Estimate"}</p>
        </div>
      )}
      {load?.ratio != null && (
        <div class={s.poster} data-testid="answer-ratio">
          <span class={s.big}>{load.ratio.toFixed(2)}<small>x usual</small></span>
          {ready && <StatusDot level={ready.level}>{ready.text}</StatusDot>}
        </div>
      )}
    </section>
  );
}
