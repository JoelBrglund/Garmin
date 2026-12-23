// Recovery tab: pure logic (no DOM, no JSX). Everything takes the loaded data object, so tests need no global state.
// Reads `summary.recovery_days` (facts per day) and the raw `days` rows (stages, breathing, charts).
// Any piece can be null: every function returns null / [] instead of throwing.
import { sleepNote } from "../../lib/today-copy.js";
import { clockLocal, fmtDay, humanize, num, relDay } from "../../lib/util.js";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const n = (v) => (isNum(v) ? v : null);
const avgOf = (vals) => { const v = vals.filter(isNum); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

export const RANGES_BODY = [{ value: 30, label: "30 days" }, { value: 60, label: "60 days" }, { value: 90, label: "90 days" }];
export const RANGES_SLEEP = [{ value: 14, label: "14 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" }];

export const RANGES_RHYTHM = [{ value: 14, label: "14 days" }, { value: 30, label: "30 days" }];

export const STAGES = [
  { key: "deep", label: "Deep", color: "--st-deep" },
  { key: "light", label: "Light", color: "--st-light" },
  { key: "rem", label: "REM", color: "--st-rem" },
  { key: "awake", label: "Awake", color: "--st-awake" },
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

// Bedtime and wake time as hours counted from the noon before, so a night never wraps around midnight (24 = 00:00, 30 = 06:00).
function inHours(sl) {
  if (!isNum(sl?.start) || !isNum(sl?.end) || sl.end <= sl.start) return { bed: null, wake: null };
  const h = (sl.start / 3600000) % 24, bed = h < 12 ? h + 24 : h;
  return { bed, wake: bed + (sl.end - sl.start) / 3600000 };
}
/** The hours the night bars span: whole hours around every night, at least 23:00 to 07:00. null without any times. */
export function nightSpan(nights) {
  const timed = nights.filter((x) => x.bed !== null);
  return timed.length ? { from: Math.floor(Math.min(23, ...timed.map((x) => x.bed))), to: Math.ceil(Math.max(31, ...timed.map((x) => x.wake))) } : null;
}

const STRIP_TONE = { "below range": "warning", "in range": "good", "above range": "above" };

/** The strip of recent nights: the newest `count` of `dates`, each { date, score, status, bed, wake, tone, label } (label = the button's name). */
export function stripNights(data, dates, count = 14) {
  const byDate = new Map(recDays(data).map((r) => [r.date, r]));
  const raw = new Map(days(data).map((d) => [d.date, d.sleep]));
  return dates.slice(-count).map((date) => {
    const sl = byDate.get(date)?.sleep;
    const score = n(sl ? sl.score : null);
    const status = score !== null && sl.status in STRIP_TONE ? sl.status : null;
    const when = fmtDay(date);
    return { date, score, status, ...inHours(raw.get(date)), tone: status ? STRIP_TONE[status] : "none", label: score === null ? `${when}, no sleep score` : `${when}, sleep score ${Math.round(score)}${status ? `, ${status}` : ""}` };
  });
}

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

/** The line under a measurement: status, a second fact, the usual range. "In range, last night 56, usual 44 to 66" */
const note = (...parts) => { const s = parts.filter(Boolean).join(", "); return s ? s[0].toUpperCase() + s.slice(1) : ""; };
const usual = (x) => (x.low ? `usual ${Math.round(x.low)} to ${Math.round(x.high)}` : "needs 4 weeks of data for a range");

export function hrvNote(h) {
  if (h.focus === null) return "No reading for this night";
  return note(statusWord("hrv", h.status)?.[0], h.focusIsAvg && h.last !== null && `last night ${Math.round(h.last)}`, usual(h));
}
export function rhrNote(r) {
  if (r.today === null) return "No reading for this day";
  return note(statusWord("rhr", r.status)?.[0], r.mean !== null && `average ${num(r.mean, 1)}`, usual(r));
}

/** "Score 78, fair" for the line under the time asleep. */
export const scoreLine = (sl) => (sl.score === null ? "" : `Score ${num(sl.score)}${sl.quality ? `, ${humanize(sl.quality).toLowerCase()}` : ""}.`);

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


/** The header: which night, and from when to when. */
export function recoveryHead(data, wanted) {
  const date = pickNight(nightDates(data), wanted);
  if (!date) return { title: "Recovery", sub: "" };
  const sl = days(data).find((d) => d.date === date)?.sleep;
  const at = (ms) => clockLocal(ms).replace(/^(\d):/, "0$1:");
  return { title: dayLabel(relDay(date), fmtDay(date)), sub: isNum(sl?.start) && isNum(sl?.end) ? `${at(sl.start)} to ${at(sl.end)}` : "" };
}
