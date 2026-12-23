// One planned session as a single row: badge, name, status, length (a picker for climbing), and a "More" button that opens
// Move / Remove / Skip / Restore. Climbing also has an inline "Mark done" for when the watch did not record it.
import { useState } from "preact/hooks";
import { Button } from "../../components/Button.jsx";
import { ActivityBadge } from "../../components/Icon.jsx";
import { SCHEDULE_TYPE } from "../../lib/icons.js";
import { climbLengths } from "../../lib/schedule.js";
import { setClimbLength, toggleDone, toggleSkip, removeSession } from "../../lib/schedule-actions.js";
import { dur } from "../../lib/util.js";
import { CheckGlyph, DotsGlyph } from "./Glyphs.jsx";
import { openMove } from "./Sheets.jsx";
import { edit } from "../../state/plan.js";
import s from "./Session.module.css";

const LENGTHS = climbLengths();

/** The climbing length picker: a native select (a wheel on iPhone) that reads like the minutes text of the other rows. */
export function LengthPicker({ id, minutes }) {
  return (
    <span class={s.lenPick} style={{ "--n": dur(minutes * 60).length - 0.4 }}>
      <select value={minutes} data-len-id={id} aria-label={`Climbing length, ${minutes} minutes`}
        onChange={(e) => {
          const el = e.currentTarget;
          edit(() => setClimbLength(id, el.value));
          setTimeout(() => { if (document.contains(el) && document.activeElement !== el) el.focus(); }, 0); // keep focus on the picker after the redraw
        }}>
        {LENGTHS.map((m) => <option key={m} value={m}>{dur(m * 60)}</option>)}
      </select>
    </span>
  );
}

/** A small status pill. On a phone the plain "Done" pill shrinks to a check (the word stays for screen readers); `full` keeps the text. */
export function StatusChip({ state, text, full = false }) {
  if (!state) return null;
  const label = text || { done: "Done", skipped: "Skipped", optional: "Optional", missed: "Missed" }[state];
  return (
    <span class={`${s.chip} ${s[state] || ""} ${full ? s.full : ""}`}>
      {state === "done" && <CheckGlyph class={s.chipCheck} />}
      <span class={state === "done" && !full ? s.chipText : ""}>{label}</span>
    </span>
  );
}

export function Session({ row }) {
  const [open, setOpen] = useState(false);
  const menuId = `menu-${row.id.replace(/[^\w-]/g, "-")}`;
  const act = (fn) => () => { setOpen(false); edit(fn); };
  return (
    <div class={`${s.session} ${row.state === "skipped" ? s.skippedRow : ""} ${row.state === "done" ? s.doneRow : ""}`}>
      <div class={s.row}>
        <span class={s.badge} aria-hidden="true"><ActivityBadge type={SCHEDULE_TYPE[row.kind]} /></span>
        <b class={s.title} title={row.title}>{row.title}</b>
        <StatusChip state={row.state} />
        {row.climbLen !== null ? <LengthPicker id={row.id} minutes={row.climbLen} /> : <span class={s.mins}>{row.minutes ? dur(row.minutes * 60) : ""}</span>}
        {row.canTick && (
          <Button quick class={s.tick} onClick={() => edit(() => toggleDone(row.id))}>
            <CheckGlyph class={s.tickIcon} /><span class={s.tickText}>Mark done</span>
          </Button>
        )}
        <button type="button" class={s.more} aria-label={`More options for ${row.title}`} aria-expanded={open} aria-controls={menuId} onClick={() => setOpen(!open)}>
          <DotsGlyph class={s.dots} />
        </button>
      </div>
      <div class={s.menu} id={menuId} hidden={!open}>
        {row.text && <p class={s.detail}>{row.text}</p>}
        <div class={s.actions}>
          {row.canUntick && <Button class={s.act} onClick={act(() => toggleDone(row.id))}>Mark not done</Button>}
          {row.canMove && <Button class={s.act} onClick={() => { setOpen(false); openMove(row.date, row.kind, row.title); }}>Move</Button>}
          {row.canRemove && <Button class={s.act} onClick={act(() => removeSession(row.date, row.kind))}>Remove</Button>}
          {row.canSkip && <Button class={s.act} onClick={act(() => toggleSkip(row.id))}>Skip</Button>}
          {row.canRestore && <Button class={s.act} onClick={act(() => toggleSkip(row.id))}>Restore</Button>}
        </div>
      </div>
    </div>
  );
}
