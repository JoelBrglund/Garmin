// Fitness charts in folds, all on one range (30 days to 1 year): running and swim VO2 max, running efficiency, swim pace, SWOLF,
// fitness age and weight. A fold exists when there is data for it at all; a range with nothing in it says so inside the fold.
import { Card } from "../../components/Card.jsx";
import { Chip, ChipRow } from "../../components/Chip.jsx";
import { Fold } from "../../components/Fold.jsx";
import { Rows } from "../../components/Rows.jsx";
import { dur, num } from "../../lib/util.js";
import { Chart, WhenOpen } from "./Lazy.jsx";
import { RANGES, ageRows, fitnessSeries, kgText, weightReadings } from "./model.js";
import { swimUnit } from "./log-model.js";
import { fitRange } from "./state.js";
import s from "./Fitness.module.css";

const last = (v) => { for (let i = v.length - 1; i >= 0; i--) if (typeof v[i] === "number") return v[i]; return null; };

export function Fitness({ data, folds, tileIds }) {
  const range = fitRange.value;
  const fs = fitnessSeries(data, range);
  const f = data.summary?.fitness;
  const rangeName = RANGES.find((r) => r.value === range)?.label || `${range} days`;
  const has = (key, id) => folds[key] || tileIds.has(id);
  const readings = weightReadings(data);
  const pace = (v) => dur(v, "clock");

  return (
    <Card>
      <ChipRow label="Chart range">
        {RANGES.map((r) => <Chip key={r.value} active={r.value === range} onClick={() => { fitRange.value = r.value; }}>{r.label}</Chip>)}
      </ChipRow>
      <div class={s.grid}>
        {has("runVo2", "tr-run-vo2") && (
          <Fold id="tr-run-vo2" title="Running VO2 max" value={f?.vo2_run?.value != null ? num(f.vo2_run.value, 1) : undefined}>
            <WhenOpen>
              <Chart label={`Running VO2 max, last ${rangeName}`} dates={fs.run.dates} unit="ml/kg/min" digits={1}
                series={[{ label: "Each run", values: fs.run.raw, color: "--muted", mode: "dots" }, { label: "Smoothed", values: fs.run.line, color: "--s1" }]} empty={`No runs in the last ${rangeName}.`} />
            </WhenOpen>
            <p class="note">Worked out from your running pace and heart rate, the way Garmin does it. Each dot is one run. The line is the median of your last 3 runs. Higher means fitter. The figure beside the title is the median of the last 6 weeks.</p>
          </Fold>
        )}
        {has("swimVo2", "tr-swim-vo2") && (
          <Fold id="tr-swim-vo2" title="Swim VO2 max" value={f?.vo2_swim?.value != null ? num(f.vo2_swim.value, 1) : undefined}>
            <WhenOpen>
              <Chart label={`Swim VO2 max, last ${rangeName}`} dates={fs.swimVo2.dates} digits={1}
                series={fs.swimVo2.pools.map((p, i) => ({ label: p.label, values: p.line, color: i % 2 ? "--s2" : "--s1", connect: true }))} empty={`No swims in the last ${rangeName}.`} />
            </WhenOpen>
            <p class="note">Swim speed at a given effort, scaled to the running number. Each point is the median of your last 5 swims in that pool. Drill and technique swims are left out. Read it as up, down or flat, not as a true VO2 max.</p>
          </Fold>
        )}
        {has("eff", "tr-eff") && (
          <Fold id="tr-eff" title="Running efficiency" value={f?.run_efficiency?.value != null ? `${num(f.run_efficiency.value, 2)} m/beat` : undefined}>
            <WhenOpen>
              <Chart label={`Running efficiency, last ${rangeName}`} dates={fs.eff.dates} unit="m/beat" digits={2}
                series={[{ label: "Each run", values: fs.eff.raw, color: "--muted", mode: "dots" }, { label: "Smoothed", values: fs.eff.line, color: "--s1" }]} empty={`No runs in the last ${rangeName}.`} />
            </WhenOpen>
            <p class="note">Metres you cover per heartbeat. A higher number at the same effort means you run more efficiently. The line is the median of your last 3 runs. The figure beside the title is the median of the last 6 weeks.</p>
          </Fold>
        )}
        {has("swimPace", "tr-swim-pace") && (
          <Fold id="tr-swim-pace" title="Swim pace" value={last(fs.swimPace.values) !== null ? `${pace(last(fs.swimPace.values))} ${swimUnit()}` : undefined}>
            <WhenOpen>
              <Chart label={`Swim pace per swim, last ${rangeName}. Faster is higher.`} dates={fs.swimPace.dates} invert fmt={pace} axisFmt={pace}
                series={[{ label: `Pace ${swimUnit()}`, values: fs.swimPace.values, color: "--s1", connect: true }]} empty={`No swims in the last ${rangeName}.`} />
            </WhenOpen>
            <p class="note">Average pace while swimming {swimUnit()}. The axis runs downwards, so a faster swim sits higher.</p>
          </Fold>
        )}
        {folds.swolf && (
          <Fold id="tr-swolf" title="SWOLF" value={last(fs.swolf.values) !== null ? num(last(fs.swolf.values)) : undefined}>
            <WhenOpen>
              <Chart label={`SWOLF per swim, last ${rangeName}. Lower is better, shown higher.`} dates={fs.swolf.dates} invert
                series={[{ label: "SWOLF", values: fs.swolf.values, color: "--s3", connect: true }]} empty={`No swims in the last ${rangeName}.`} />
            </WhenOpen>
            <p class="note">Strokes plus seconds per length. Lower means more efficient technique, so a better swim sits higher on the chart.</p>
          </Fold>
        )}
        {folds.age && (
          <Fold id="tr-age" title="Fitness age" value={`${num(f.fitness_age.fitness_age, 1)} years`}>
            <Rows items={ageRows(f.fitness_age).map(([label, value]) => ({ label, value }))} />
            <p class="note">Garmin works out your fitness age from your vigorous activity, resting heart rate and body mass index.</p>
          </Fold>
        )}
        {has("weight", "tr-weight") && (
          <Fold id="tr-weight" title="Weight" value={readings.length ? kgText(readings[readings.length - 1].kg) : undefined}>
            <WhenOpen>
              <Chart label={`Weight, last ${rangeName}`} dates={fs.weight.dates} digits={1} unit={kgText(1).split(" ")[1]}
                series={[{ label: "Weight", values: fs.weight.values, color: "--s1", connect: true }]} empty={`No weigh-ins in the last ${rangeName}.`} />
            </WhenOpen>
          </Fold>
        )}
      </div>
    </Card>
  );
}
