// Recovery tab: pure logic (no DOM, no JSX). Everything takes the loaded data object, so tests need no global state.
// Reads `summary.recovery_days` (facts per day) and the raw `days` rows (stages, breathing, charts).
// Any piece can be null: every function returns null / [] instead of throwing.
import { sleepNote } from "../../lib/today-copy.js";
import { clockLocal, fmtDay } from "../../lib/util.js";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const n = (v) => (isNum(v) ? v : null);
const avgOf = (vals) => { const v = vals.filter(isNum); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

export const RANGES_BODY = [{ value: 30, label: "30 days" }, { value: 60, label: "60 days" }, { value: 90, label: "90 days" }];
export const RANGES_SLEEP = [{ value: 14, label: "14 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" }];

export const RANGES_RHYTHM = [{ value: 14, label: "14 days" }, { value: 30, label: "30 days" }];

export const STAGES = [
  { key: "deep", label: "Deep", color: "--s1" },
  { key: "light", label: "Light", color: "--s2" },
  { key: "rem", label: "REM", color: "--s3" },
  { key: "awake", label: "Awake", color: "--s4" },
];

const days = (data) => (data && Array.isArray(data.days) ? data.days : []);
const recDays = (data) => (data && data.summary && Array.isArray(data.summary.recovery_days) ? data.summary.recovery_days : []);

/** The nights the picker can step through, ascending: the summary's days, else raw days with any recovery reading. */
export function nightDates(data) {
  const fromSummary = recDays(data).map((r) => r.date);
  if (fromSummary.length) return fromSummary;
  return days(data).filter((d) => d.sleep || d.hrv || isNum(d.rhr)).map((d) => d.date).slice(-30);
}

/** The selected night if it is in the list, else the newest one (null with no nights). */
export const pickNight = (dates, wanted) => (dates.includes(wanted) ? wanted : dates[dates.length - 1] || null);

const STRIP_TONE = { "below range": "warning", "in range": "good", "above range": "above" };

/** The strip of recent nights: the newest `count` of `dates`, each { date, score, status, tone, label } (label = the button's name). */
export function stripNights(data, dates, count = 14) {
  const byDate = new Map(recDays(data).map((r) => [r.date, r]));
  return dates.slice(-count).map((date) => {
    const sl = byDate.get(date)?.sleep;
    const score = n(sl ? sl.score : null);
    const status = score !== null && sl.status in STRIP_TONE ? sl.status : null;
    const when = fmtDay(date);
    return { date, score, status, tone: status ? STRIP_TONE[status] : "none", label: score === null ? `${when}, no sleep score` : `${when}, sleep score ${Math.round(score)}${status ? `, ${status}` : ""}` };
  });
}

/** Where a value sits in a range, for the range indicator: the range fills the middle half of the scale. */
export function rangeScale(value, low, high) {
  if (![value, low, high].every(isNum) || high <= low) return null;
  const w = high - low, min = low - w / 2, max = high + w / 2;
  const at = (v) => Math.max(0, Math.min(1, (v - min) / (max - min)));
  return { pos: at(value), lo: at(low), hi: at(high), clamped: value < min || value > max };
}

const STATUS_HRV = { "in range": "within", "below range": "below", "above range": "above" };

function hrvModel(rec, day) {
  const h = rec && rec.hrv, raw = day && day.hrv;
  const last = n(h ? h.last_night : null) ?? n(raw ? raw.avg : null);
  const avg3 = n(h ? h.avg_3night : null);
  const low = n(h ? h.baseline_low : null), high = n(h ? h.baseline_high : null);
  const hasBand = isNum(low) && isNum(high) && high > low;
  const focus = avg3 ?? last;
  return {
    last, avg3, nights: h ? h.nights_used || 0 : 0, low: hasBand ? low : null, high: hasBand ? high : null,
    source: hasBand ? h.baseline_source : null, status: hasBand && h && h.status ? h.status : null,
    focus, focusIsAvg: avg3 !== null,
    scale: hasBand ? rangeScale(focus, low, high) : null,
    weekly: n(h ? h.weekly_avg : null) ?? n(raw ? raw.weekly : null),
    garmin: (h && h.garmin_status) || (raw && raw.status) || null,
    high5: n(raw ? raw.high5 : null),
  };
}

function rhrModel(rec, day) {
  const r = rec && rec.resting_hr;
  const today = n(r ? r.today : null) ?? n(day ? day.rhr : null);
  const low = n(r ? r.baseline_low : null), high = n(r ? r.baseline_high : null);
  const hasBand = isNum(low) && isNum(high) && high > low;
  return {
    today, mean: n(r ? r.baseline_mean : null), low: hasBand ? low : null, high: hasBand ? high : null,
    diff: n(r ? r.diff : null), status: hasBand && r && r.status ? r.status : null,
    scale: hasBand ? rangeScale(today, low, high) : null,
  };
}

function sleepModel(rec, day) {
  const s = day && day.sleep, r = rec && rec.sleep;
  const total = n(r ? r.duration_s : null) ?? n(s ? s.total : null);
  const need = n(r ? r.need_s : null) ?? (s && isNum(s.needMinutes) && s.needMinutes > 0 ? s.needMinutes * 60 : null);
  const score = n(r ? r.score : null) ?? n(s ? s.score : null);
  const quality = (r && r.quality) || (s && s.quality) || null;
  const stageSec = s ? STAGES.map((st) => ({ ...st, sec: n(s[st.key]) })) : [];
  const haveStages = stageSec.some((x) => isNum(x.sec) && x.sec > 0);
  const inBed = haveStages ? stageSec.reduce((t, x) => t + (x.sec || 0), 0) : null;
  const pctOfNeed = n(r ? r.duration_pct_of_need : null) ?? (isNum(total) && need ? Math.round((total / need) * 100) : null);
  return {
    has: isNum(total) || isNum(score), total, need, pctOfNeed, score, quality,
    stages: haveStages ? stageSec.map((x) => ({ ...x, share: inBed ? Math.round(((x.sec || 0) / inBed) * 100) : 0 })) : [],
    inBed, start: n(s ? s.start : null), end: n(s ? s.end : null), avg3: n(r ? r.avg_score_3night : null),
    note: s ? sleepNote(s.feedback, s.insight) : "",
    awakeCount: n(s ? s.awakeCount : null), avgHR: n(s ? s.avgHR : null),
    resp: s && isNum(s.respAvg) ? { avg: s.respAvg, min: n(s.respMin), max: n(s.respMax) } : null,
    factors: s && s.factors ? Object.entries(s.factors).map(([key, f]) => ({ key, value: n(f && f.value), quality: (f && f.quality) || null })) : [],
  };
}

/** Everything the tab shows for one night: { date, rec, sleep, hrv, rhr, verdict } or null with no date. */
export function nightModel(data, date) {
  if (!date) return null;
  const day = days(data).find((d) => d.date === date) || null;
  const rec = recDays(data).find((r) => r.date === date) || null;
  const out = { date, rec, sleep: sleepModel(rec, day), hrv: hrvModel(rec, day), rhr: rhrModel(rec, day) };
  out.empty = !out.sleep.has && out.hrv.focus === null && out.rhr.today === null;
  return out;
}

/** The last `count` day rows up to and including `date` (ascending). */
export const windowDays = (data, date, count) => days(data).filter((d) => d.date <= date).slice(-count);

/** HRV series for the chart. Band: Garmin's range of each day when sent, else the selected night's flat range. */
export function hrvSeries(data, date, count, band) {
  const rows = windowDays(data, date, count);
  const dates = rows.map((d) => d.date);
  const values = rows.map((d) => n(d.hrv ? d.hrv.avg : null));
  const lows = rows.map((d) => n(d.hrv ? d.hrv.low : null) ?? (band ? band.low : null));
  const highs = rows.map((d) => n(d.hrv ? d.hrv.high : null) ?? (band ? band.high : null));
  const hasBand = lows.some(isNum) && highs.some(isNum);
  return { dates, values, lows: hasBand ? lows : null, highs: hasBand ? highs : null, count: values.filter(isNum).length };
}

export function rhrSeries(data, date, count, band) {
  const rows = windowDays(data, date, count);
  const values = rows.map((d) => n(d.rhr));
  const flat = (v) => rows.map(() => v);
  return { dates: rows.map((d) => d.date), values, lows: band && band.low !== null ? flat(band.low) : null, highs: band && band.high !== null ? flat(band.high) : null, count: values.filter(isNum).length };
}

/** Sleep trend: score, stacked stage hours (null for a night without all stages) and averages over the window. */
export function sleepTrend(data, date, count) {
  const rows = windowDays(data, date, count);
  const hours = (v) => (isNum(v) ? v / 3600 : null);
  const stages = STAGES.map((st) => ({ ...st, values: rows.map((d) => (d.sleep ? hours(d.sleep[st.key]) : null)) }));
  const complete = rows.map((_, i) => stages.every((st) => isNum(st.values[i])));
  return {
    dates: rows.map((d) => d.date),
    score: rows.map((d) => n(d.sleep ? d.sleep.score : null)),
    stages: stages.map((st) => ({ ...st, values: st.values.map((v, i) => (complete[i] ? v : null)) })),
    avgScore: avgOf(rows.map((d) => (d.sleep ? d.sleep.score : null))),
    avgAsleepS: avgOf(rows.map((d) => (d.sleep ? d.sleep.total : null))),
    nights: rows.filter((d) => d.sleep && isNum(d.sleep.total)).length,
  };
}

/** Clock text for minutes since midnight (bedtimes after midnight run past 1440: 1470 is 00:30). */
export function clockMin(min) {
  if (!isNum(min)) return "–";
  const t = clockLocal((((Math.round(min) % 1440) + 1440) % 1440) * 60000);
  return /^\d:/.test(t) ? `0${t}` : t;
}

const LEVEL_WORD = { steady: ["Steady", "good"], mixed: ["Mixed", "warning"], irregular: ["Irregular", "serious"] };

/** Sleep consistency from `summary.sleep_consistency` for the 14 or 30 night window; null without the block.
 *  Chart values are hours (a bedtime after midnight is above 24) so the axis can tick on whole and half hours. */
export function consistencyModel(data, range) {
  const sc = data && data.summary ? data.summary.sleep_consistency : null;
  if (!sc || typeof sc !== "object") return null;
  const w = sc[`last_${range}`] || null;
  const first = new Date(Date.parse(`${sc.as_of}T12:00:00Z`) - (range - 1) * 86400000).toISOString().slice(0, 10);
  const nights = (sc.nights || []).filter((x) => x.date >= first);
  const word = w && LEVEL_WORD[w.level] ? LEVEL_WORD[w.level] : null;
  const ok = !!(w && word && isNum(w.bed_spread));
  return {
    range, ok, word, reason: ok ? "" : (w && w.reason) || "Needs 7 nights with sleep times.",
    headline: ok ? `Bedtime varies by ${w.bed_spread} min` : "",
    wakeLine: ok ? `Wake time varies by ${w.wake_spread} min` : "",
    bedMedian: ok ? clockMin(w.bed_median) : null, wakeMedian: ok ? clockMin(w.wake_median) : null,
    dates: nights.map((x) => x.date), bed: nights.map((x) => x.bed / 60), wake: nights.map((x) => x.wake / 60),
  };
}

export const NEEDS_HISTORY = "Needs 4 weeks of data for a range.";

/** Plain-English lines. Every string on the tab that depends on data is made here (and tested). */
export function hrvCopy(h) {
  if (h.focus === null) return { headline: "No HRV reading for this night.", detail: "" };
  const who = h.focusIsAvg ? "Your 3-night average" : "Last night's reading";
  if (!h.low) return { headline: `${who} is ${Math.round(h.focus)} ms.`, detail: NEEDS_HISTORY };
  const range = `${Math.round(h.low)} to ${Math.round(h.high)} ms`;
  const k = STATUS_HRV[h.status];
  if (k === "below") return { headline: `${who} is below your usual range of ${range}.`, detail: "" };
  if (k === "above") return { headline: `${who} is above your usual range of ${range}.`, detail: "" };
  if (k === "within") return { headline: `${who} is within your usual range of ${range}.`, detail: "" };
  return { headline: `Your usual range is ${range}.`, detail: "" };
}

export function rhrCopy(r) {
  if (r.today === null) return { headline: "No resting heart rate for this day.", detail: "" };
  if (!r.low) return { headline: `Resting heart rate is ${Math.round(r.today)} bpm.`, detail: NEEDS_HISTORY };
  const range = `${Math.round(r.low)} to ${Math.round(r.high)} bpm`;
  const diff = r.diff === null || r.diff === 0 ? "" : `${Math.abs(Math.round(r.diff * 10) / 10)} bpm ${r.diff > 0 ? "above" : "below"} your average.`;
  if (r.status === "above range") return { headline: `Higher than your usual range of ${range}.`, detail: diff };
  if (r.status === "below range") return { headline: `Lower than your usual range of ${range}.`, detail: diff };
  return { headline: `Within your usual range of ${range}.`, detail: diff };
}

/** Status word and colour level for the HRV and resting-HR statuses. */
export function statusWord(kind, status) {
  if (!status) return null;
  if (kind === "rhr") return { above: ["Higher than usual", "warning"], below: ["Lower than usual", "good"] }[status.split(" ")[0]] || ["In range", "good"];
  return { below: ["Below range", "warning"], above: ["Above range", "good"] }[status.split(" ")[0]] || ["In range", "good"];
}

export const dayLabel = (relative, iso) => (relative === "Today" ? "Last night" : relative === "Yesterday" ? "Night before last" : `Night to ${iso}`);

/** Labels for Garmin's score factors (the stress factor is left out on purpose: the owner does not want stress shown). */
export const FACTOR_LABELS = { totalDuration: "Duration", deepPercentage: "Deep sleep", lightPercentage: "Light sleep", remPercentage: "REM sleep", awakeCount: "Awakenings", restlessness: "Restlessness" };

export { isolated, withAlpha } from "../../lib/util.js";

