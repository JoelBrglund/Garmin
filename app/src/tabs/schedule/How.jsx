// The reset button for the plan. It sits in a fold so it is not pressed by accident.
import { Button } from "../../components/Button.jsx";
import { Fold } from "../../components/Fold.jsx";
import { resetWeek } from "../../lib/schedule-actions.js";
import { edit } from "../../state/plan.js";
import s from "./How.module.css";

export function How() {
  return (
    <Fold id="sched-how" title="Reset plan">
      <p class={`note ${s.reset}`}><Button onClick={() => edit(resetWeek)}>Reset to the standard week</Button></p>
    </Fold>
  );
}
