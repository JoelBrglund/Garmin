// The Training tab: "what have I done and am I getting fitter?"
// Order: the answer (verdict + load ratio), At a glance (tiles with sparklines), Activities (filter, hours, log by week), Load, Fitness charts.
// Reads `summary` (docs/DATA.md) plus the raw activities; every part may be missing and the tab still draws something calm.
import { SectionTitle } from "../../components/Card.jsx";
import { data as dataSignal } from "../../state/store.js";
import { Activities } from "./Activities.jsx";
import { Answer } from "./Answer.jsx";
import { Fitness } from "./Fitness.jsx";
import { Glance } from "./Glance.jsx";
import { Load } from "./Load.jsx";
import { weeklyLoad } from "./log-model.js";
import { fitnessFolds, glanceTiles, loadModel, readiness, verdictModel } from "./model.js";
import s from "./Training.module.css";

export function TrainingTab() {
  const d = dataSignal.value;
  if (!d) return null;
  const sum = d.summary || null;
  const tiles = glanceTiles(d);
  const verdict = verdictModel(sum);
  const load = loadModel(sum);
  const weeks = weeklyLoad(sum, d.activities || []);
  const fold = fitnessFolds(d);
  const tileIds = new Set(tiles.map((t) => t.id));
  const anyFitness = Object.values(fold).some(Boolean) || tileIds.size > 0;

  return (
    <div class={s.page}>
      <Answer verdict={verdict} load={load} ready={readiness(load?.ratio)} />
      <div class={s.glance}><Glance verdict={verdict} tiles={tiles} /></div>
      <div class={s.activities}>
        <SectionTitle>Activities</SectionTitle>
        <Activities data={d} />
      </div>
      {(load?.hasAny || weeks.some((w) => w.load > 0)) && (
        <div class={s.load}>
          <SectionTitle>Load</SectionTitle>
          <Load load={load} verdict={verdict} weeks={weeks} />
        </div>
      )}
      {anyFitness && <div class={s.fitness}><SectionTitle>Trends</SectionTitle><Fitness data={d} folds={fold} tileIds={tileIds} /></div>}
    </div>
  );
}
