// One day of the plan: heading (weekday, date, Today), its session rows, notes, and the Add button.
import { Card } from "../../components/Card.jsx";
import { Button } from "../../components/Button.jsx";
import { PlusGlyph } from "./Glyphs.jsx";
import { Session } from "./Session.jsx";
import { openAdd } from "./Sheets.jsx";
import s from "./DaySection.module.css";

export function DaySection({ head, rows, notes }) {
  return (
    <Card class={s.day} id={`sched-day-${head.date}`} tabIndex={-1}>
      <div class={s.head}>
        <h2>{head.weekday}</h2>
        <span class={s.date}>{head.today ? "today" : head.dateText}</span>
        <Button class={s.add} aria-label={`Add a session on ${head.full}`} onClick={() => openAdd(head.date)}><PlusGlyph class={s.plus} /><span class={s.addText}>Add</span></Button>
      </div>
      {rows.map((r) => <Session key={r.id} row={r} />)}
      {notes.map((n) => <p class={`note ${s.note}`} key={n}>{n}</p>)}
    </Card>
  );
}
