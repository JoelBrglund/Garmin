// The two sheets of the Schedule tab: "Add a session" (any kind; bike and run ask for a length) and "Move" (pick a day).
import { useState } from "preact/hooks";
import { Button } from "../../components/Button.jsx";
import { ActivityBadge } from "../../components/Icon.jsx";
import { closeSheet, openSheet } from "../../components/Sheet.jsx";
import { SCH } from "../../lib/config.js";
import { SCHEDULE_TYPE } from "../../lib/icons.js";
import { addSession, moveSession } from "../../lib/schedule-actions.js";
import { buildSchedule, schedState } from "../../lib/schedule.js";
import { fmtDay } from "../../lib/util.js";
import { ADD_LENGTHS, addChoices, moveChoices } from "./model.js";
import { edit } from "./state.js";
import s from "./Sheets.module.css";

function AddBody({ date }) {
  const [ask, setAsk] = useState(null); // "bike" or "run" while a length is being chosen
  const st = schedState();
  const done = (kind, minutes) => { edit(() => addSession(date, kind, minutes)); closeSheet(); };
  if (ask) {
    return (
      <div class={s.list}>
        <p class={s.step}>{SCH.kinds[ask].label}: how long?</p>
        <div class={s.lengths}>
          {ADD_LENGTHS.map((m) => <button type="button" key={m} class={s.choice} onClick={() => done(ask, m)}><b>{m} min</b></button>)}
        </div>
        <Button class={s.back} onClick={() => setAsk(null)}>Back</Button>
      </div>
    );
  }
  return (
    <div class={s.list}>
      {addChoices(date, st).map((c) => (
        <button type="button" key={c.kind} class={`${s.choice} ${s.kind}`} disabled={c.planned} onClick={() => (c.asks ? setAsk(c.kind) : done(c.kind))}>
          <span class={s.badge} aria-hidden="true"><ActivityBadge type={SCHEDULE_TYPE[c.kind]} /></span>
          <span class={s.text}><b>{c.label}</b><span class={s.note}>{c.note}</span></span>
        </button>
      ))}
    </div>
  );
}

function MoveBody({ date, kind }) {
  const st = schedState(), plan = buildSchedule({ state: st });
  return (
    <div class={s.list}>
      <p class={s.step}>Pick the day to move it to. The plan re-plans extra cardio around the new layout.</p>
      {moveChoices(plan, st, date, kind).map((c) => (
        <button type="button" key={c.date} class={s.choice} disabled={c.off} onClick={() => { edit(() => moveSession(date, kind, c.date)); closeSheet(); }}>
          <span class={s.text}><b>{c.title}</b><span class={s.note}>{c.note}</span></span>
        </button>
      ))}
    </div>
  );
}

export const openAdd = (date) => openSheet(`Add a session on ${fmtDay(date)}`, () => <AddBody date={date} />);
export const openMove = (date, kind, title) => openSheet(`Move ${title}`, () => <MoveBody date={date} kind={kind} />);
