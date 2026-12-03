// Load: how much training in the last 7 days against your weekly average, the load ratio, load by activity type, load focus
// and the weekly load chart. Load is Garmin's training load number for each workout, added up.
import { Card, Grid2 } from "../../components/Card.jsx";
import { Fold } from "../../components/Fold.jsx";
import { StackBar } from "../../components/Meter.jsx";
import { StatusDot } from "../../components/StatusDot.jsx";
import { Tile, Tiles } from "../../components/Tile.jsx";
import { VO } from "../../lib/config.js";
import { dist, num } from "../../lib/util.js";
import { Chart, WhenOpen } from "./Lazy.jsx";
import { RangeBar } from "./RangeBar.jsx";
import { RATIO_BAND } from "./model.js";
import s from "./Load.module.css";

export function Load({ load, verdict, weeks }) {
  const hasWeeks = weeks.some((w) => w.load > 0);
  return (
    <div class={s.wrap}>
      {load && (
        <Card title="Load">
          <Tiles>
            {load.last7 !== null && <Tile label="Last 7 days" value={load.last7} sub={load.last7Cardio !== null ? <><b>{load.last7Cardio}</b> of it from cardio</> : null} />}
            {load.avg !== null && <Tile label="Weekly average, 4 weeks" value={load.avg} sub={load.avgCardio !== null ? <><b>{load.avgCardio}</b> of it from cardio</> : null} />}
          </Tiles>
          {load.ratio !== null && (
            <div class={s.ratio}>
              <div class={s.ratioTop}><span>Cardio load ratio</span><b>{load.ratioText}</b></div>
              <RangeBar value={load.ratio} lo={RATIO_BAND.lo} hi={RATIO_BAND.hi} max={RATIO_BAND.max} color="--s1"
                label={`Cardio load ratio ${num(load.ratio, 2)} times your average. The usual range is ${RATIO_BAND.lo} to ${RATIO_BAND.hi}.`} />
              {load.word && <p class="small"><StatusDot level={load.word.level}>{load.word.text}</StatusDot></p>}
              <p class="small muted">Your cardio load of the last 7 days divided by your weekly average over 4 weeks. The usual range is {RATIO_BAND.lo} to {RATIO_BAND.hi}.</p>
            </div>
          )}
        </Card>
      )}

      {load && (load.types.length > 0 || load.focus) && (
        <Grid2>
          <Card title="Load by activity, last 28 days">
            {load.types.length ? <StackBar parts={load.types.map((t) => ({ label: t.label, value: t.value, color: t.color }))} format={(v) => num(v)} /> : <p class="empty">No cardio in the last 28 days.</p>}
          </Card>
          <Card title="Load focus, last 28 days">
            {load.focus ? load.focus.map((p) => (
              <div class={s.focus} key={p.key}>
                <div class={s.focusTop}><span>{p.label}</span><span><b>{p.load}</b> load, {p.percent}%</span></div>
                <RangeBar value={p.share} lo={p.lo} hi={p.hi} color={p.color} label={`${p.label}: ${p.percent}% of your load. ${p.text}.`} />
                <div class="small muted">{p.text}</div>
              </div>
            )) : <p class="empty">No workouts in the last 28 days.</p>}
          </Card>
        </Grid2>
      )}

      {hasWeeks && (
        <Fold id="tr-load" title="Load per week" value={num(weeks[weeks.length - 1].load)}>
          <WhenOpen>
            <Chart kind="bars" label={`Training load per week, last ${weeks.length} weeks`} dates={weeks.map((w) => w.date)} series={[{ label: "Load", values: weeks.map((w) => w.load), color: "--s1" }]} height={180} />
          </WhenOpen>
          <p class="note">Garmin's training load for every workout, added up per week. Raise it gradually. The current week is not finished.</p>
        </Fold>
      )}

      {verdict && verdict.signals.length > 0 && (
        <Fold id="tr-signals" title="What the status is based on">
          <div class={s.signals}>
            {verdict.signals.map((x) => (
              <div class={s.signal} key={x.key}>
                <span class={s.signalHead}><b>{x.label}</b><StatusDot level={x.level}>{x.word}</StatusDot></span>
                <span class="small muted">{x.detail}</span>
              </div>
            ))}
          </div>
          {!verdict.hasSwimSignal && <p class="note">Swim VO2 max needs at least {VO.minN} swims of {dist(VO.swimMinDist)} or more in the same pool in each of the last two 4-week periods.</p>}
        </Fold>
      )}
    </div>
  );
}
