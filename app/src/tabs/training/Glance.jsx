// "At a glance": the verdict (status word, why, how many signals point which way), then Running VO2 max and Weekly load as
// two large tiles with a sparkline, and every other figure as a plain row (label left, value right). Each tile or row opens
// the fold with its chart. A single large tile spans the full width (Glance.module.css, checked by e2e-training.mjs).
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

const HERO = ["tr-run-vo2", "tr-load"];

function Notes({ t }) {
  const tr = t.trend;
  return (
    <>
      {tr && (
        <span class={s.note}>
          {tr.word ? <StatusDot level={tr.level}>{tr.word}</StatusDot> : null}{tr.word ? " " : ""}{tr.rest}
        </span>
      )}
      {t.notes.map((n) => <span class={s.note} key={n}>{n}</span>)}
    </>
  );
}

function GlanceTile({ t }) {
  return (
    <button type="button" class={s.tile} data-testid="glance-tile" onClick={() => openFold(t.id)}>
      <span class={s.label}>{t.label}</span>
      <span class={s.value}>{t.value}<small>{t.unit}</small></span>
      <Notes t={t} />
      <Spark spark={t.spark} />
    </button>
  );
}

function GlanceRow({ t }) {
  return (
    <button type="button" class={s.row} data-testid="glance-tile" onClick={() => openFold(t.id)}>
      <span class={s.rowText}><span class={s.rowLabel}>{t.label}</span><Notes t={t} /></span>
      <span class={s.rowValue}>{t.value}<small>{t.unit}</small></span>
    </button>
  );
}

export function Glance({ verdict, tiles }) {
  const big = tiles.filter((t) => HERO.includes(t.id));
  const rows = tiles.filter((t) => !HERO.includes(t.id));
  return (
    <Card title="At a glance">
      {verdict && <Verdict v={verdict} />}
      {tiles.length > 0
        ? <>
          {big.length > 0 && <div class={s.tiles} data-testid="glance-grid">{big.map((t) => <GlanceTile key={t.id} t={t} />)}</div>}
          {rows.length > 0 && <div class={s.rows} data-testid="glance-list">{rows.map((t) => <GlanceRow key={t.id} t={t} />)}</div>}
        </>
        : <p class="empty">{verdict ? "No fitness figures yet. They appear after a few runs, swims or a weigh-in." : "No fitness figures yet. They appear after a few weeks of runs, swims and weigh-ins."}</p>}
    </Card>
  );
}
