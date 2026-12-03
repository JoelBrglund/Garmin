// "How the plan is made": the rules in plain words, the numbers behind this week's plan, and the reset to the standard week.
import { Button } from "../../components/Button.jsx";
import { Fold } from "../../components/Fold.jsx";
import { SCH } from "../../lib/config.js";
import { resetWeek } from "../../lib/schedule-actions.js";
import { zoneText } from "../../lib/schedule.js";
import { edit } from "./state.js";
import s from "./How.module.css";

const hours = (m) => `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;

export function How({ plan, reason }) {
  const climb = SCH.climbRange;
  return (
    <Fold id="sched-how" title="How the plan is made">
      <p class="note"><b>Goals.</b> Improve: {SCH.text.improve} Maintain: {SCH.text.maintain} Recover: {SCH.text.recover} The dot on a goal marks the one suggested now. {reason}</p>
      <p class="note">{plan.why}</p>
      <p class="note"><b>Easier week.</b> In Improve, the week after three normal weeks in a row (counted from when you chose Improve) is easier: about {Math.round(SCH.deload.mult * 100)}% of the target, with lighter lifts and short optional cardio.</p>
      <p class="note"><b>Harder bike session.</b> Once weekly volume can't grow any further (the extra sessions are already at their longest), the weekly bike session gets harder step by step: tempo, threshold, hard intervals, then VO2 intervals. It moves up one step for every {SCH.hardBikeEvery} hard bike sessions you complete after that point.</p>
      <p class="note"><b>Your fixed week.</b> Lifts take {hours(SCH.minutes["lift-upper"])}, climbing {hours(SCH.minutes.climb)} (pick another length on the row, {hours(climb.min)} to {hours(climb.max)}) and swims {hours(SCH.minutes.swim)} (your team sets those). The plan adds 30 to 45 minutes of cardio after upper lifts and climbing, never after lower lifts. Easy bike or run: zone 2{zoneText(2)}, at a pace where you can talk. The weekly tempo bike (Improve only) is an easy warm-up, three hard blocks in zone 3{zoneText(3)} with easy gaps between, and an easy cool-down. The set adds up to the session length. Open a session's menu to see it.</p>
      <p class="note"><b>Running.</b> From November to April running is on a treadmill, so the plan adds one short easy run about every {SCH.runEveryDays} days. Use a session's menu to move, remove or skip it, and Add on a day to put in any session.</p>
      <p class="note"><b>Weekly target.</b> Your 4-week average cardio load times {SCH.goals.improve.mult} (Improve), {SCH.goals.maintain.mult} (Maintain) or {SCH.goals.recover.mult} (Recover). It never goes more than {Math.round((SCH.maxRamp - 1) * 100)}% above last week, and it drops when recovery says take it easy or recent load is high. For load, the swim where your legs are fresh (Thursday) counts as the harder one and Tuesday's as the easier one.</p>
      <p class="note"><b>Done and missed.</b> Garmin sessions are matched automatically. Garmin doesn't record climbing, so tick it yourself. Garmin can't tell upper from lower lifts, so a lift counts as done when any strength session is recorded that day.</p>
      <p class="note"><b>Saved on this device.</b> Your moves, ticks, skips and goal stay in this browser. Another phone or computer keeps its own.</p>
      <p class={`note ${s.reset}`}><Button onClick={() => edit(resetWeek)}>Reset to the standard week</Button></p>
    </Fold>
  );
}
