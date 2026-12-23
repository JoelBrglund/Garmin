// The Schedule tab: the field holds the goal and the next seven days as a board; under it any warnings, one section per day, the last
// 7 days, the reset button and the Google Calendar card. The plan comes from state/plan.js; the saved edits are in lib/schedule-actions.js.
import { useEffect } from "preact/hooks";
import { Banner } from "../../components/Banner.jsx";
import { Board } from "../../components/Board.jsx";
import { Card } from "../../components/Card.jsx";
import { Body, Field } from "../../components/Field.jsx";
import { schedState, suggestGoal } from "../../lib/schedule.js";
import { trackProgress } from "../../lib/schedule-actions.js";
import { edit, plan as planSignal } from "../../state/plan.js";
import { CalendarCard } from "./CalendarCard.jsx";
import { DaySection } from "./DaySection.jsx";
import { Goal } from "./Goal.jsx";
import { How } from "./How.jsx";
import { Past } from "./Past.jsx";
import { dayHead, pastModel, sessionRow, suggestion, weekDays } from "./model.js";
import s from "./Schedule.module.css";

const jump = (date) => {
  const el = document.getElementById(`sched-day-${date}`);
  if (!el) return;
  el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  el.focus({ preventScroll: true });
};

export function ScheduleTab() {
  return planSignal.value ? <Plan plan={planSignal.value} /> : null;
}

function Plan({ plan }) {
  const sug = suggestGoal(plan.ts, plan.verdict);
  useEffect(() => { if (trackProgress(plan)) edit(() => {}); }); // remembers when Improve started and when volume first maxed out

  return (
    <>
      <Field>
        <Goal goal={plan.goal} suggestedGoal={sug.goal} suggestion={suggestion(plan, sug)} />
        <Board label="Week overview" days={weekDays(plan)} onPick={jump} />
      </Field>
      <Body>
        {plan.warnings.length > 0 && <Card title="Worth a look">{plan.warnings.map((w) => <Banner key={w.text} role="note">{w.text}</Banner>)}</Card>}
        <div class={s.days}>{plan.days.map((d) => <DaySection key={d.date} head={dayHead(d)} rows={d.items.map((it) => sessionRow(it, d.date))} notes={d.notes} />)}</div>
        <div class={s.folds}>
          <Past model={pastModel(schedState(), plan, plan.today)} />
          <How />
          <CalendarCard />
        </div>
      </Body>
    </>
  );
}
