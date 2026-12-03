// The Schedule tab: plan summary (tiles, week strip, goal), warnings, one section per day, the last 7 days, how the plan
// is made, and the Google Calendar card. The plan is built by lib/schedule.js; the saved edits are in lib/schedule-actions.js.
import { useEffect } from "preact/hooks";
import { Banner } from "../../components/Banner.jsx";
import { Card } from "../../components/Card.jsx";
import { Meter } from "../../components/Meter.jsx";
import { Tile } from "../../components/Tile.jsx";
import { buildSchedule, schedState, suggestGoal } from "../../lib/schedule.js";
import { trackProgress } from "../../lib/schedule-actions.js";
import { num } from "../../lib/util.js";
import { data } from "../../state/store.js";
import { CalendarCard } from "./CalendarCard.jsx";
import { DaySection } from "./DaySection.jsx";
import { Goal } from "./Goal.jsx";
import { How } from "./How.jsx";
import { Past } from "./Past.jsx";
import { WeekStrip } from "./WeekStrip.jsx";
import { dayHead, pastModel, planTiles, sessionRow, suggestion, weekStrip } from "./model.js";
import { edit, rev } from "./state.js";
import s from "./Schedule.module.css";

const jump = (date) => {
  const el = document.getElementById(`sched-day-${date}`);
  if (!el) return;
  el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  el.focus({ preventScroll: true });
};

export function ScheduleTab() {
  rev.value; // redraw after every saved edit
  return data.value ? <Plan /> : null;
}

function Plan() {
  const st = schedState();
  const plan = buildSchedule({ state: st });
  const sug = suggestGoal(plan.ts, plan.verdict);
  const tiles = planTiles(plan);
  const past = pastModel(st, plan, plan.today);
  useEffect(() => { if (trackProgress(plan)) edit(() => {}); }); // remembers when Improve started and when volume first maxed out

  return (
    <div class={s.page}>
      <Card title="Training plan" class={s.summary} head={plan.deload ? <span class={s.chip}>Easier week</span> : null}>
        <div class={s.tiles}>
          <Tile label="Cardio load planned" value={num(tiles.planned)} sub={`Target ${num(tiles.target)}`}>
            <div class={s.meter}><Meter value={tiles.share} color="--text-2" label={`Cardio load planned ${num(tiles.planned)} of a target of ${num(tiles.target)}`} /></div>
          </Tile>
          <Tile label="Training time" value={tiles.time} sub="next 7 days" />
        </div>
        <WeekStrip days={weekStrip(plan)} onJump={jump} />
        <p class={`muted small ${s.key}`}>Bars show each day's cardio load. A ringed badge is a session you did.</p>
        <Goal goal={plan.goal} suggestedGoal={sug.goal} suggestion={suggestion(plan, sug)} />
      </Card>

      {plan.warnings.length > 0 && (
        <Card title="Worth a look" class={s.warn}>
          {plan.warnings.map((w) => <Banner key={w.text} role="note">{w.text}</Banner>)}
        </Card>
      )}

      <div class={s.days}>
        {plan.days.map((d) => <DaySection key={d.date} head={dayHead(d)} rows={d.items.map((it) => sessionRow(it, d.date))} notes={d.notes} />)}
      </div>

      <div class={s.folds}>
        <Past model={past} />
        <How plan={plan} reason={sug.reason} />
        <CalendarCard />
      </div>
    </div>
  );
}
