// The activity log: sport filter chips, weekly hours, this week and the last four weeks, then the workouts grouped by week.
// A row opens the detail sheet. The numbers per sport come from `summary.activities.stats` (log-model.js `keyStats`).
import { Card } from "../../components/Card.jsx";
import { Button } from "../../components/Button.jsx";
import { Empty } from "../../components/Empty.jsx";
import { Chip, ChipRow } from "../../components/Chip.jsx";
import { Fold } from "../../components/Fold.jsx";
import { folds } from "../../components/fold-state.js";
import { ActivityBadge, ActivityTile } from "../../components/Icon.jsx";
import { openSheet } from "../../components/Sheet.jsx";
import { Tile, Tiles } from "../../components/Tile.jsx";
import { actColorVar, dur, humanize, num } from "../../lib/util.js";
import { ActivitySheet } from "./ActivitySheet.jsx";
import { Chart, WhenOpen } from "./Lazy.jsx";
import { SHOWN_WEEKS, filterActs, groupByWeek, periodTotals, plural, rowModel, sheetModel, totalsText, typeCounts, weekSummary, weeklyHours } from "./log-model.js";
import { actFilter } from "./state.js";
import s from "./Activities.module.css";

function Row({ a, stats, data }) {
  const r = rowModel(a, stats);
  const open = () => { const m = sheetModel(a, stats, data); openSheet(<span class={s.sheetTitle}><ActivityBadge type={a.type} /><span>{m.title}</span></span>, () => <ActivitySheet m={m} />); };
  return (
    <li>
      <button type="button" class={s.row} onClick={open} data-testid="activity-row">
        <ActivityTile type={r.type} />
        <span class={s.head}>
          <span class={s.name}>{r.name}</span>
          <span class={s.when}>{r.when}</span>
          {r.meta && <span class={s.meta}>{r.meta}</span>}
        </span>
        {r.stats.length > 0 && (
          <span class={s.stats}>
            {r.stats.map((c) => <span class={s.stat} key={c.label}><b>{c.value}{c.unit && <small>{c.unit}</small>}</b><span>{c.label}</span></span>)}
          </span>
        )}
      </button>
    </li>
  );
}

// A week is a <details>: header line and a row of sport icons when closed, the rows when open. Open state lives in `folds` (by id).
const ICONS_MAX = 8;
const seenNewest = new Set();
function Week({ g, stats, data }) {
  const id = `tr-wk-${g.monday}`;
  return (
    <details class={s.week} id={id} open={folds.has(id)} onToggle={(e) => { if (e.currentTarget.open) folds.add(id); else folds.delete(id); }}>
      <summary class={s.weekHead}>
        <span class={s.weekLabel}>{g.label}</span>
        <span class={s.weekIcons} aria-hidden="true">{g.types.slice(0, ICONS_MAX).map((ty) => <ActivityBadge key={ty} type={ty} class={s.weekIcon} />)}</span>
        <span class={`${s.weekSum} muted`}>{weekSummary(g)}</span>
      </summary>
      <ul class={s.list}>{g.acts.map((a) => <Row key={a.activityId} a={a} stats={stats} data={data} />)}</ul>
    </details>
  );
}

export function Activities({ data }) {
  const all = data.activities || [];
  const sum = data.summary || null;
  const stats = sum?.activities?.stats || null;
  const counts = typeCounts(all);
  const type = counts.some((c) => c.type === actFilter.value) ? actFilter.value : "all";
  const list = filterActs(all, type);
  const totals = periodTotals(list);
  const hours = weeklyHours(sum, all, type);
  const groups = groupByWeek(list);
  const shown = groups.slice(0, SHOWN_WEEKS), older = groups.slice(SHOWN_WEEKS);
  const olderN = older.reduce((t, g) => t + g.count, 0);
  const filtered = type !== "all";
  if (shown[0] && !seenNewest.has(shown[0].monday)) { seenNewest.add(shown[0].monday); folds.add(`tr-wk-${shown[0].monday}`); } // the newest week starts open

  if (!all.length) return <Card title="Activities"><Empty>No activities yet. Workouts appear here after your watch syncs with Garmin Connect.</Empty></Card>;
  return (
    <div class={s.wrap}>
      <ChipRow label="Filter by sport">
        <Chip active={type === "all"} onClick={() => { actFilter.value = "all"; }}>All<small class={s.count}>{num(all.length)}</small></Chip>
        {counts.map((c) => (
          <Chip key={c.type} active={type === c.type} onClick={() => { actFilter.value = c.type; }}>
            <span class={s.chipIn}><ActivityBadge type={c.type} class={s.chipIcon} /><span>{c.label}</span><small class={s.count}>{num(c.count)}</small></span>
          </Chip>
        ))}
      </ChipRow>

      <Tiles>
        <Tile label="This week" value={num(totals.week.workouts)} unit={totals.week.workouts === 1 ? "workout" : "workouts"} sub={totalsText(totals.week)} />
        <Tile label="Last 4 weeks" value={num(totals.month.workouts)} unit={totals.month.workouts === 1 ? "workout" : "workouts"} sub={totalsText(totals.month)} />
      </Tiles>

      <Fold id="tr-hours" title="Hours per week">
        <WhenOpen>
          <Chart kind="bars" label={`Training time per week, last ${hours.length} weeks${filtered ? `, ${humanize(type)} only` : ""}`} dates={hours.map((w) => w.date)}
            series={[{ label: "Hours", values: hours.map((w) => w.hours), color: (filtered && actColorVar(type)) || "--s1", format: (v) => dur(v * 3600) }]}
            fmt={(v) => dur(v * 3600)} height={170} empty="No training time in these weeks." />
        </WhenOpen>
      </Fold>

      <Card class={s.log}>
        <div class={s.logHead}>
          <h2>{filtered ? humanize(type) : "All activities"}</h2>
          <span class="muted small">{plural(list.length, "workout")}</span>
          {filtered && <Button onClick={() => { actFilter.value = "all"; }}>Show all activities</Button>}
        </div>
        {shown.map((g) => <Week key={g.monday} g={g} stats={stats} data={data} />)}
        {older.length > 0 && (
          <Fold id="tr-older" title="Show older weeks" value={`${plural(olderN, "workout")}`}>
            {older.map((g) => <Week key={g.monday} g={g} stats={stats} data={data} />)}
          </Fold>
        )}
      </Card>
    </div>
  );
}
