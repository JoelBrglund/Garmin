// "At a glance": the verdict (status word, why, how many signals point which way), then one tile per fitness figure with a
// sparkline. This is the tab's one memorable element. A tile opens the fold with its chart. The grid never leaves a hole:
// the last tile spans the rest of its row (rules in Glance.module.css, checked by e2e-training.mjs for 1 to 7 tiles).
import { Card } from "../../components/Card.jsx";
import { openFold } from "../../components/fold-state.js";
import { StatusDot } from "../../components/StatusDot.jsx";
import { Spark } from "./Spark.jsx";
import s from "./Glance.module.css";

function Verdict({ v }) {
  return (
    <div class={s.verdict}>
      <StatusDot level={v.level} big>{v.label}</StatusDot>
      {v.reason && <p class={s.reason}>{v.reason}</p>}
      <p class="small muted">{v.line ? `Estimate. ${v.line}` : "Estimate"}</p>
    </div>
  );
}

function GlanceTile({ t }) {
  const tr = t.trend;
  return (
    <button type="button" class={s.tile} data-testid="glance-tile" onClick={() => openFold(t.id)}>
      <span class={s.label}>{t.label}</span>
      <span class={s.value}>{t.value}<small>{t.unit}</small></span>
      {tr && (
        <span class={s.note}>
          {tr.word ? <StatusDot level={tr.level}>{tr.word}</StatusDot> : null}{tr.word ? " " : ""}{tr.rest}
        </span>
      )}
      {t.notes.map((n) => <span class={s.note} key={n}>{n}</span>)}
      <Spark spark={t.spark} />
    </button>
  );
}

export function Glance({ verdict, tiles }) {
  return (
    <Card title="At a glance">
      {verdict && <Verdict v={verdict} />}
      {tiles.length > 0
        ? <div class={s.wrap}><div class={s.tiles} data-testid="glance-grid">{tiles.map((t) => <GlanceTile key={t.id} t={t} />)}</div></div>
        : <p class="empty">{verdict ? "No fitness figures yet. They appear after a few runs, swims or a weigh-in." : "No fitness figures yet. They appear after a few weeks of runs, swims and weigh-ins."}</p>}
    </Card>
  );
}
