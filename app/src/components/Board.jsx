// Board = seven days side by side, each a stack of blocks: one block per session, as tall as it is long, in the activity's colour.
// A filled block is done, an outlined one is planned, a faint one is skipped. The minutes stand under each day.
// days = [{ key, name, num, today, total, label, blocks: [{ type, minutes, done, skipped }] }]; label is the day in words.
// onPick(key): the days become buttons.
import { activityColorVar, iconName } from "../lib/icons.js";
import { Icon } from "./Icon.jsx";
import s from "./Board.module.css";

const TALL = 0.75, LOW = 28; // px per minute, and the least height that still fits the glyph

function Day({ d }) {
  return (
    <>
      <span class={s.stack} aria-hidden="true">
        {d.blocks.length === 0 && <i class={s.rest} />}
        {d.blocks.map((b, i) => {
          const c = activityColorVar(b.type) || "--act-other";
          return (
            <span key={i} class={`${s.block} ${b.done ? s.done : ""} ${b.skipped ? s.skipped : ""}`} style={{ height: `${Math.max(LOW, Math.round((b.minutes || 0) * TALL))}px`, "--c": `var(${c})`, "--g": `var(${c === "--act-strength" ? "--on-act-strength" : "--on-act"})` }}>
              <Icon name={iconName(b.type)} />
            </span>
          );
        })}
      </span>
      <span class={`${s.name} ${d.today ? s.today : ""}`} aria-hidden="true">{d.name}</span>
      {d.num && <span class={s.num} aria-hidden="true">{d.num}</span>}
      <span class={s.total} aria-hidden="true">{d.total || "Rest"}</span>
    </>
  );
}

export function Board({ label, days, onPick }) {
  if (onPick) {
    return (
      <div class={s.board} role="group" aria-label={label}>
        {days.map((d) => <button type="button" key={d.key} class={s.day} aria-label={d.label} aria-current={d.today ? "date" : undefined} onClick={() => onPick(d.key)}><Day d={d} /></button>)}
      </div>
    );
  }
  return <ul class={s.board} aria-label={label}>{days.map((d) => <li key={d.key} class={s.day}><span class="sr-only">{d.label}</span><Day d={d} /></li>)}</ul>;
}
