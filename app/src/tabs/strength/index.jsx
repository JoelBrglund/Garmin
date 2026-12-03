// The Strength tab (shown only when Hevy data exists): gym status, muscle balance, lift progress, personal records,
// recovery after lifting and muscle freshness. All numbers come from summary.strength (docs/DATA.md).
import { lazy, Suspense } from "preact/compat";
import { signal } from "@preact/signals";
import { Card } from "../../components/Card.jsx";
import { Chip, ChipRow } from "../../components/Chip.jsx";
import { StatusDot } from "../../components/StatusDot.jsx";
import { num } from "../../lib/util.js";
import { data } from "../../state/store.js";
import { Balance } from "./Balance.jsx";
import { Hero } from "./Hero.jsx";
import { List } from "./List.jsx";
import { afterModel, balanceModel, freshRows, heroModel, kgText, liftChoices, liftSeries, pickLift, recordRows, strengthOf, weightUnit } from "./model.js";
import s from "./Strength.module.css";

const Chart = lazy(() => import("../../components/Chart.jsx").then((m) => ({ default: m.Chart })));
const liftKey = signal(null);

export function StrengthTab() {
  const d = data.value;
  if (!d) return null;
  const st = strengthOf(d);
  if (!st) {
    return <Card raised><h2>Strength numbers are not ready</h2><p class="note">They are worked out when the dashboard updates. Press refresh in a few minutes. If this stays, check the Hevy key in the project settings.</p></Card>;
  }
  const lifts = liftChoices(st), cur = pickLift(lifts, liftKey.value);
  const series = cur ? liftSeries(cur) : null;
  const records = recordRows(st), after = afterModel(st), fresh = freshRows(st);
  return (
    <div class={s.page}>
      <div class={s.heroArea}><Hero hero={heroModel(st)} /></div>
      <div class={s.balanceArea}><Balance model={balanceModel(st)} /></div>
      <div class={s.liftsArea}>
        <Card title="Lift progress">
          {cur ? (
            <>
              <div class={s.chips}><ChipRow label="Lift">{lifts.map((l) => <Chip key={l.key} active={l.key === cur.key} onClick={() => { liftKey.value = l.key; }}>{l.name}</Chip>)}</ChipRow></div>
              <div class={s.liftHead}><h3>{cur.name}, estimated 1RM</h3><span class={s.best}>Best {kgText(series.best)}</span></div>
              <Suspense fallback={<div class={s.hold} />}>
                <Chart label={`${cur.name}, estimated one-rep max by session`} unit={weightUnit()} dates={series.dates} height={200} dots={series.values.length < 40}
                  series={[{ label: "1RM", values: series.values, color: "--s1" }]}
                  readout={(i) => `1RM ${num(series.values[i])} ${weightUnit()}, best set ${series.rows[i].set}`}
                  tableCols={[{ label: "Estimated 1RM", values: series.rows.map((r) => r.e1rm), format: String }, { label: "Best set", values: series.rows.map((r) => r.set) }]} />
              </Suspense>
              <p class="note">Estimated one-rep max (1RM) from your best set each session. A rising line means you are getting stronger.</p>
            </>
          ) : <p class="empty">Each lift needs two sessions before it shows a line.</p>}
        </Card>
      </div>
      <div class={s.recordsArea}>
        <Card title="Recent personal records">
          {records.length ? <List items={records.map((r) => ({ label: r.name, value: <span class={s.row}><b>{r.main}</b><span class={s.sub}>{r.sub}</span></span> }))} /> : <p class="empty">No new records yet.</p>}
        </Card>
      </div>
      <div class={s.freshArea}>
        <Card title="Muscle freshness">
          {fresh.length ? (
            <div class={s.fresh}>
              {fresh.map((f) => (
                <div class={s.freshRow} key={f.key}>
                  <span class={s.freshName}>{f.label}</span>
                  <span class={s.freshWhen}>{f.when}</span>
                  <StatusDot level={f.fresh ? "good" : ""}>{f.word}</StatusDot>
                </div>
              ))}
            </div>
          ) : <p class="empty">No lifting logged yet.</p>}
          <p class="note">A group counts as worked hard after 4 or more sets, and as fresh again after 2 days.</p>
        </Card>
      </div>
      <div class={s.afterArea}>
        <Card title="Recovery after lifting" class={s.after}>
          {after.length ? after.map((g) => (
            <div key={g.cond}>
              <h3>{g.cond}</h3>
              <List items={g.rows.map((r) => ({ label: r.label, value: <span class={s.row}>{r.value && <b>{r.value}</b>}<span class={s.sub}>{r.sub}</span></span> }))} />
            </div>
          )) : <p class="empty">Not enough data yet.</p>}
          <p class="note">Each row compares the day after lifting with the day after other days. The first value is after lifting.</p>
        </Card>
      </div>
    </div>
  );
}
