// The Training tab: "what have I done and am I getting fitter?"
// The field: status, load against the usual, load per week. Under it: fitness figures (each opens its chart), load, and the workouts.
// Reads `summary` (docs/DATA.md) plus the raw activities; every part may be missing and the tab still draws something calm.
import { Card, SectionTitle } from "../../components/Card.jsx";
import { Body, Field } from "../../components/Field.jsx";
import { data as dataSignal } from "../../state/store.js";
import { Activities } from "./Activities.jsx";
import { Answer } from "./Answer.jsx";
import { Fitness } from "./Fitness.jsx";
import { Load } from "./Load.jsx";
import { loadBySport, weeklyLoad } from "./log-model.js";
import { fitnessFolds, glanceTiles, loadModel, readiness, verdictModel } from "./model.js";

export function TrainingTab() {
  const d = dataSignal.value;
  if (!d) return null;
  const sum = d.summary || null;
  const tiles = glanceTiles(d).filter((t) => t.id !== "tr-load"); // the load is in the field
  const verdict = verdictModel(sum);
  const load = loadModel(sum);
  const weeks = weeklyLoad(sum, d.activities || []);
  const fold = fitnessFolds(d);
  const anyFitness = Object.values(fold).some(Boolean) || tiles.length > 0;

  return (
    <>
      <Field><Answer verdict={verdict} load={load} ready={readiness(load?.ratio)} weeks={loadBySport(sum, d.activities)} /></Field>
      <Body cols>
        <div>
          {anyFitness ? <Fitness data={d} folds={fold} tiles={tiles} /> : <Card title="Fitness"><p class="empty">No fitness figures yet. They appear after a few weeks of runs, swims and weigh-ins.</p></Card>}
          {(load?.hasAny || weeks.some((w) => w.load > 0)) && <><SectionTitle>Load</SectionTitle><Load load={load} verdict={verdict} weeks={weeks} /></>}
        </div>
        <div>
          <SectionTitle>Workouts</SectionTitle>
          <Activities data={d} />
        </div>
      </Body>
    </>
  );
}
