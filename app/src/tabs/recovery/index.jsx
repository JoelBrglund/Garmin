// The Recovery tab: how well did I recover, and what is my body doing? Order: last night (time asleep, stages),
// HRV, resting heart rate, sleep trend, then details in folds. Everything depends on the selected night.
// Pure logic and every data-dependent sentence live in model.js (tested); this file only lays them out.
import { useMemo } from "preact/hooks";
import { Card, SectionTitle } from "../../components/Card.jsx";
import { DayPicker } from "../../components/DayPicker.jsx";
import { Empty as EmptyState } from "../../components/Empty.jsx";
import { Fold } from "../../components/Fold.jsx";
import { Rows } from "../../components/Rows.jsx";
import { Segmented } from "../../components/Segmented.jsx";
import { Status, StatusDot } from "../../components/StatusDot.jsx";
import { Tile, Tiles } from "../../components/Tile.jsx";
import { dur, fmtDay, humanize, num, relDay } from "../../lib/util.js";
import { data } from "../../state/store.js";
import { Night } from "./Night.jsx";
import { RangeBar } from "./RangeBar.jsx";
import { RChart } from "./RChart.jsx";
import { bodyRange, recNight, sleepRange } from "./state.js";
import {
  dayLabel, FACTOR_LABELS, hrvCopy, hrvSeries, nightDates, nightModel, pickNight, RANGES_BODY, RANGES_SLEEP,
  rhrCopy, rhrSeries, sleepTrend, statusWord,
} from "./model.js";
import s from "./Recovery.module.css";

const dash = "–";
const ms = (v) => (v === null ? dash : num(v));

function Empty() {
  return (
    <Card>
      <EmptyState>No recovery data yet. Sleep, HRV and resting heart rate appear here after your watch syncs with Garmin Connect.</EmptyState>
    </Card>
  );
}

function StageRows({ sleep }) {
  if (!sleep.stages.length) return null;
  return (
    <Card title="Sleep stages">
      <ul class={s.stages}>
        {sleep.stages.map((x) => (
          <li key={x.key}>
            <span class={s.stageName}><i style={{ background: `var(${x.color})` }} />{x.label}</span>
            <span class={s.stageTime}>{dur(x.sec)}</span>
            <span class={s.stageShare}>{x.share}%</span>
            <span class={s.stageBar} aria-hidden="true"><span style={{ width: `${x.share}%`, background: `var(${x.color})` }} /></span>
          </li>
        ))}
      </ul>
      <p class="note">Shares are of the {dur(sleep.inBed)} you spent in bed, awake time included.</p>
    </Card>
  );
}

function HrvSection({ m }) {
  const h = m.hrv;
  const copy = hrvCopy(h);
  const word = statusWord("hrv", h.status);
  const label = h.scale ? `${h.focusIsAvg ? "3-night average" : "Last night"} ${Math.round(h.focus)} ms against your usual range of ${Math.round(h.low)} to ${Math.round(h.high)} ms` : "";
  const range = bodyRange.value;
  const series = useMemo(() => hrvSeries(data.value, m.date, range, h.low !== null ? h : null), [data.value, m.date, range, h.low, h.high]);
  return (
    <>
      <SectionTitle>Heart rate variability</SectionTitle>
      <Card>
        <p class={s.lead}>The small changes in the time between heartbeats, measured while you sleep. Higher than your usual generally means you are well recovered.</p>
        <Tiles>
          <Tile label="Last night" value={ms(h.last)} unit={h.last !== null ? "ms" : undefined} />
          <Tile label={`${h.nights >= 2 ? h.nights : 3}-night average`} value={ms(h.avg3)} unit={h.avg3 !== null ? "ms" : undefined} />
        </Tiles>
        <div class={s.reading}>
          {word && <p class={s.status}><StatusDot level={word[1]}>{word[0]}</StatusDot></p>}
          <p class={s.headline}>{copy.headline}</p>
          {copy.detail && <p class={`${s.detail} muted`}>{copy.detail}</p>}
          <RangeBar scale={h.scale} low={h.low} high={h.high} unit="ms" label={label} color="--s1" />
        </div>
        <div class={s.chartHead}>
          <Segmented label="HRV chart range" options={RANGES_BODY} value={range} onChange={(v) => { bodyRange.value = v; }} />
        </div>
        <RChart
          label={`HRV by night, last ${range} days${h.low !== null ? ", with your usual range shaded" : ""}`}
          dates={series.dates} unit="ms" kind="line" yMax={0}
          line={{ label: "HRV", values: series.values, color: "--s1" }}
          band={series.lows ? { lows: series.lows, highs: series.highs } : null}
        />
        <p class={`${s.key} muted`}>{series.lows ? "Line: your nightly HRV. Shaded: your usual range on each night." : series.count ? "Line: your nightly HRV. No usual range yet. Needs 4 weeks of data for a range." : ""}</p>
      </Card>
    </>
  );
}

function RhrSection({ m }) {
  const r = m.rhr;
  const copy = rhrCopy(r);
  const word = statusWord("rhr", r.status);
  const label = r.scale ? `Resting heart rate ${Math.round(r.today)} bpm against your usual range of ${Math.round(r.low)} to ${Math.round(r.high)} bpm` : "";
  const range = bodyRange.value;
  const series = useMemo(() => rhrSeries(data.value, m.date, range, r.low !== null ? r : null), [data.value, m.date, range, r.low, r.high]);
  return (
    <>
      <SectionTitle>Resting heart rate</SectionTitle>
      <Card>
        <p class={s.lead}>Your lowest steady heart rate over the day. It tends to rise when you are tired, ill or under strain.</p>
        <Tiles>
          <Tile label="Today" value={r.today !== null ? num(r.today) : dash} unit={r.today !== null ? "bpm" : undefined} />
          <Tile label="Your average" value={r.mean !== null ? num(r.mean, 1) : dash} unit={r.mean !== null ? "bpm" : undefined} />
        </Tiles>
        <div class={s.reading}>
          {word && <p class={s.status}><StatusDot level={word[1]}>{word[0]}</StatusDot></p>}
          <p class={s.headline}>{copy.headline}</p>
          {copy.detail && <p class={`${s.detail} muted`}>{copy.detail}</p>}
          <RangeBar scale={r.scale} low={r.low} high={r.high} unit="bpm" label={label} color="--s2" />
        </div>
        <div class={s.chartHead}>
          <Segmented label="Resting heart rate chart range" options={RANGES_BODY} value={range} onChange={(v) => { bodyRange.value = v; }} />
        </div>
        <RChart
          label={`Resting heart rate by day, last ${range} days${r.low !== null ? ", with your usual range shaded" : ""}`}
          dates={series.dates} unit="bpm" kind="line"
          line={{ label: "Resting HR", values: series.values, color: "--s2" }}
          band={series.lows ? { lows: series.lows, highs: series.highs } : null}
        />
        <p class={`${s.key} muted`}>{series.lows ? "Line: your resting heart rate. Shaded: your usual range as of this night, drawn across the whole chart." : series.count ? "Line: your resting heart rate. Needs 4 weeks of data for a range." : ""}</p>
      </Card>
    </>
  );
}

function TrendSection({ m }) {
  const range = sleepRange.value;
  const t = useMemo(() => sleepTrend(data.value, m.date, range), [data.value, m.date, range]);
  const hrs = (v) => dur(v * 3600);
  const summary = t.nights ? `Average over ${t.nights} ${t.nights === 1 ? "night" : "nights"}: ${t.avgScore !== null ? `score ${num(t.avgScore)}, ` : ""}${dur(t.avgAsleepS)} asleep.` : "";
  return (
    <>
      <SectionTitle>Sleep trend</SectionTitle>
      <Card>
        <Segmented label="Sleep trend range" options={RANGES_SLEEP} value={range} onChange={(v) => { sleepRange.value = v; }} />
        {summary && <p class={s.summary}>{summary}</p>}
        <div class={s.trend}>
        <div>
        <h3 class={s.chartTitle}>Sleep score</h3>
        <RChart label={`Sleep score by night, last ${range} days`} dates={t.dates} kind="line" yMax={100} line={{ label: "Score", values: t.score, color: "--s1" }} />
        </div>
        <div>
        <h3 class={s.chartTitle}>Hours in each stage</h3>
        <RChart
          label={`Sleep stages by night, last ${range} days`} dates={t.dates} kind="stack" stages={t.stages}
          tableCols={t.stages.map((st) => ({ label: st.label, values: st.values, format: hrs }))}
        />
        <div class={s.legend} aria-hidden="true">
          {t.stages.map((st) => <span key={st.key}><i style={{ background: `var(${st.color})` }} />{st.label}</span>)}
        </div>
        </div>
        </div>
      </Card>
    </>
  );
}

function Details({ m }) {
  const sl = m.sleep, h = m.hrv;
  const night = [
    { label: "Average heart rate", value: sl.avgHR !== null ? `${num(sl.avgHR)} bpm` : null },
    { label: "Breathing", value: sl.resp ? `${num(sl.resp.avg, 1)} breaths a minute${sl.resp.min !== null && sl.resp.max !== null ? `, from ${num(sl.resp.min)} to ${num(sl.resp.max)}` : ""}` : null },
    { label: "Times awake", value: sl.awakeCount !== null ? num(sl.awakeCount) : null },
  ].filter((x) => x.value);
  const hrvRows = [
    { label: "Garmin's HRV label", value: h.garmin ? humanize(h.garmin) : null },
    { label: "7-night average", value: h.weekly !== null ? `${num(h.weekly)} ms` : null },
    { label: "Highest 5 minutes", value: h.high5 !== null ? `${num(h.high5)} ms` : null },
  ].filter((x) => x.value);
  const factors = sl.factors.filter((f) => FACTOR_LABELS[f.key] && (f.quality || f.value !== null));
  return (
    <>
      <SectionTitle>Details</SectionTitle>
      {night.length > 0 && <Fold id="rec-night" title="Overnight body signals"><Rows items={night} /></Fold>}
      {hrvRows.length > 0 && <Fold id="rec-hrv" title="More on HRV"><Rows items={hrvRows} /></Fold>}
      {factors.length > 0 && (
        <Fold id="rec-score" title="What makes up the score">
          <Rows items={factors.map((f) => ({ label: FACTOR_LABELS[f.key], value: <>{f.value !== null && `${num(f.value)}% `}<Status value={f.quality} /></> }))} />
          <p class="note">Garmin rates each part of the night. The score combines them.</p>
        </Fold>
      )}
      <Fold id="rec-how" title="How these are worked out">
        <div class={s.how}>
          <h3>HRV range</h3>
          <p>Garmin sends a range it calls balanced. When it does, that is your range. Without it, the range is your average over the last six weeks, plus and minus the usual spread from night to night.</p>
          <h3>3-night average</h3>
          <p>The mean of your last three nights. It smooths out one bad night, so the status uses it rather than a single reading.</p>
          <h3>Resting heart rate range</h3>
          <p>Your average over the previous 30 days, plus and minus the usual spread. It needs 14 days of readings. Higher than the range means higher than usual, which is the worse direction.</p>
          <h3>Sleep score and need</h3>
          <p>Garmin gives each night a score from 0 to 100. Under 60 is poor, and 90 or more is excellent. Your need is Garmin's estimate for your age and recent activity. Under 85% of it counts as short.</p>
          <h3>Stage shares</h3>
          <p>Deep, light, REM and awake add up to your time in bed. The big time asleep number leaves out the awake part.</p>
        </div>
      </Fold>
    </>
  );
}

export function RecoveryTab() {
  const d = data.value;
  const dates = nightDates(d);
  const date = pickNight(dates, recNight.value);
  const m = useMemo(() => nightModel(d, date), [d, date]);
  if (!m || m.empty) return <Empty />;
  const sl = m.sleep;
  return (
    <>
      <DayPicker dates={dates} value={date} onChange={(v) => { recNight.value = v; }} labelFn={(iso) => dayLabel(relDay(iso), fmtDay(iso))} />
      {sl.has ? <Night sleep={sl} /> : (
        <Card raised><p class="empty">No sleep was recorded for this night. Wear your watch to bed to see it here.</p></Card>
      )}
      <StageRows sleep={sl} />
      <div class={s.pair}>
        <div><HrvSection m={m} /></div>
        <div><RhrSection m={m} /></div>
      </div>
      <TrendSection m={m} />
      <Details m={m} />
    </>
  );
}
