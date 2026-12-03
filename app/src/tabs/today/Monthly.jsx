// The monthly summary: a sheet that opens by itself once on the first open during days 1 to 3 of a month, and a button on
// Today for those days. All numbers come from `summary.monthly` (Python); this file only draws them.
import { useEffect } from "preact/hooks";
import { Button } from "../../components/Button.jsx";
import { openSheet } from "../../components/Sheet.jsx";
import { Tile, Tiles } from "../../components/Tile.jsx";
import { gapNote, markSeen, monthlyDue, monthlyRows, monthlyShown, readSeen } from "../../lib/monthly.js";
import { fmtDay, humanize, localToday, num } from "../../lib/util.js";
import s from "./Monthly.module.css";

function MonthlySheet({ m }) {
  const gap = gapNote(m);
  const sports = m.sports.map((x) => `${humanize(x.type)} ${x.workouts}`).join(", ");
  return (
    <div class={s.body}>
      <Tiles>
        {monthlyRows(m).map((r) => (
          <Tile key={r.key} label={r.label} value={r.value} unit={r.unit}
            sub={<>{r.note && <span class={s.note}>{r.note}</span>}{r.change && <span class={`${s.change} ${s[r.tone]}`}>{r.change}</span>}</>} />
        ))}
      </Tiles>
      {m.best_week && <p class={s.line}>Best week starts {fmtDay(m.best_week.week_start, { day: "numeric", month: "short" })}, load {num(m.best_week.load)}</p>}
      {sports && <p class={s.line}>{sports}</p>}
      {gap && <p class={s.line}>{gap}</p>}
    </div>
  );
}

const open = (m) => openSheet(`${m.label} in numbers`, () => <MonthlySheet m={m} />);

/** Renders the Today button in days 1 to 3, and opens the sheet by itself once per month on this device. */
export function MonthlyEntry({ monthly }) {
  const key = monthly?.month;
  useEffect(() => {
    if (!monthlyDue(localToday(), readSeen(), monthly)) return;
    markSeen(monthly.month); // marked when shown, so a reload does not open it again
    open(monthly);
  }, [key]);
  if (!monthlyShown(localToday(), monthly)) return null;
  return <div class={s.entry}><Button onClick={() => open(monthly)}>{monthly.label} summary</Button></div>;
}
