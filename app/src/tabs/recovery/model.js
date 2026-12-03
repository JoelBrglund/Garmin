// Recovery tab: pure logic (no DOM, no JSX). Everything takes the loaded data object, so tests need no global state.
// Reads `summary.recovery_days` (facts per day) and the raw `days` rows (stages, breathing, charts).
// Any piece can be null: every function returns null / [] instead of throwing.
import { sleepNote } from "../../lib/today-copy.js";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const n = (v) => (isNum(v) ? v : null);
const avgOf = (vals) => { const v = vals.filter(isNum); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

export const RANGES_BODY = [{ value: 30, label: "30 days" }, { value: 60, label: "60 days" }, { value: 90, label: "90 days" }];
export const RANGES_SLEEP = [{ value: 14, label: "14 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" }];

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

export const NEEDS_HISTORY = "Needs 4 weeks of data for a range.";

/** Plain-English lines. Every string on the tab that depends on data is made here (and tested). */
export function hrvCopy(h) {
  if (h.focus === null) return { headline: "No HRV reading for this night.", detail: "HRV comes from the watch while you sleep. Wear it overnight to get one." };
  const who = h.focusIsAvg ? "Your 3-night average" : "Last night's reading";
  if (!h.low) return { headline: `${who} is ${Math.round(h.focus)} ms.`, detail: NEEDS_HISTORY };
  const range = `${Math.round(h.low)} to ${Math.round(h.high)} ms`;
  const by = h.source === "garmin" ? "Garmin sets this range for you." : "This range comes from your own last six weeks.";
  const k = STATUS_HRV[h.status];
  if (k === "below") return { headline: `${who} is below your usual range of ${range}.`, detail: `A low reading can follow hard training, a short night, illness or stress. ${by}` };
  if (k === "above") return { headline: `${who} is above your usual range of ${range}.`, detail: `A high reading is usually a sign you are well recovered. ${by}` };
  if (k === "within") return { headline: `${who} is within your usual range of ${range}.`, detail: by };
  return { headline: `Your usual range is ${range}.`, detail: by };
}

export function rhrCopy(r) {
  if (r.today === null) return { headline: "No resting heart rate for this day.", detail: "" };
  if (!r.low) return { headline: `Resting heart rate is ${Math.round(r.today)} bpm.`, detail: NEEDS_HISTORY };
  const range = `${Math.round(r.low)} to ${Math.round(r.high)} bpm`;
  const diff = r.diff === null ? "" : r.diff === 0 ? "" : ` That is ${Math.abs(Math.round(r.diff * 10) / 10)} bpm ${r.diff > 0 ? "above" : "below"} your average.`;
  if (r.status === "above range") return { headline: `Higher than your usual range of ${range}.`, detail: `A raised resting rate can follow hard training, poor sleep, illness or stress.${diff}` };
  if (r.status === "below range") return { headline: `Lower than your usual range of ${range}.`, detail: `A lower resting rate usually means good recovery or fitness.${diff}` };
  return { headline: `Within your usual range of ${range}.`, detail: diff.trim() };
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

/** "#338ced" -> "rgba(51,140,237,0.18)". Falls back to the input for non-hex values. */
export function withAlpha(color, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return color;
  const v = parseInt(m[1], 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}

/** Indices of values that have no neighbour on either side (a line cannot show them, so they get a dot). */
export function isolated(values) {
  const out = [];
  values.forEach((v, i) => { if (isNum(v) && !isNum(values[i - 1]) && !isNum(values[i + 1])) out.push(i); });
  return out;
}

