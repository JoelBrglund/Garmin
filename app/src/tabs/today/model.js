// Today tab: everything that is worked out from `summary` before drawing. Pure (no DOM, no JSX), so node:test covers it.
// Every function accepts null or partial input and returns something drawable (or null). Nothing here throws on missing data.
import { buildSchedule, schedState, sessionTitle } from "../../lib/schedule.js";
import { actTime, actDate, dist, dur, humanize, nz, num, pace, paceUnit } from "../../lib/util.js";
import { planLine } from "../../lib/today-copy.js";

/** The load ratio bands (summary.recovery.load.status: < 0.7 light, > 1.2 heavy). Same numbers as fetch/calc_config.py. */
export const LOAD_BAND = { low: 0.7, high: 1.2 };
/** Sleep counts as "in range" between these shares of the sleep need (fetch/calc_config.py). */
export const SLEEP_BAND = { low: 0.85, high: 1.15 };

/** Where the normal range sits on the little track, in percent. Fixed, so "in range" always looks the same. */
export const TRACK = { from: 28, to: 72 };

/** Position (percent) of a reading on the track, or null. The band edges sit at TRACK.from and TRACK.to. */
export function trackPosition(value, low, high) {
  if (![value, low, high].every(nz) || high <= low) return null;
  const at = TRACK.from + ((value - low) / (high - low)) * (TRACK.to - TRACK.from);
  return Math.round(Math.max(3, Math.min(97, at)) * 10) / 10;
}

const STATUS_WORD = { "below range": "Below range", "in range": "In range", "above range": "Above range", light: "Light", usual: "Usual", heavy: "Heavy" };
// The unfavourable end of each reading. Green = inside the usual range, amber = the unfavourable side, grey = unusual but not a warning.
const UNFAVOURABLE = { hrv: "below range", rhr: "above range", sleep: "below range", load: "heavy" };
export function statusLevel(kind, status) {
  if (!status) return "";
  if (status === UNFAVOURABLE[kind]) return "warning";
  return status === "in range" || status === "usual" ? "good" : "";
}

/** "below range" / "in range" / "above range" for a value the data did not judge itself. */
export function rangeStatus(value, low, high) {
  if (![value, low, high].every(nz)) return null;
  return value < low ? "below range" : value > high ? "above range" : "in range";
}

const range = (a, b) => {
  const whole = Number.isInteger(a) && Number.isInteger(b);
  return `${num(a, whole ? 0 : 1)} to ${num(b, whole ? 0 : 1)}`;
};
const NEEDS_HISTORY = "No range yet. It needs about two weeks of readings.";

function reading(kind, label, value, unit, status, track, lines) {
  return { kind, label, value, unit, status: status ? STATUS_WORD[status] : null, level: statusLevel(kind, status), track, lines: lines.filter(Boolean) };
}

function hrvReading(h) {
  h = h || {};
  const value = nz(h.avg_3night) ? h.avg_3night : h.last_night;
  const status = h.status || rangeStatus(value, h.baseline_low, h.baseline_high);
  const label = nz(h.avg_3night) ? "HRV, 3-night average" : "HRV, last night";
  const hasRange = nz(h.baseline_low) && nz(h.baseline_high);
  return reading("hrv", label, nz(value) ? num(value, Number.isInteger(value) ? 0 : 1) : "–", nz(value) ? "ms" : "", nz(value) ? status : null,
    nz(value) && hasRange ? { pct: trackPosition(value, h.baseline_low, h.baseline_high) } : null,
    [!nz(value) ? "No reading for this night." : null,
      nz(h.avg_3night) && nz(h.last_night) ? `Last night ${num(h.last_night)} ms` : null,
      nz(value) ? (hasRange ? `Your range ${range(h.baseline_low, h.baseline_high)} ms` : NEEDS_HISTORY) : null]);
}

function rhrReading(r) {
  r = r || {};
  const has = nz(r.today);
  const hasRange = nz(r.baseline_low) && nz(r.baseline_high);
  const status = r.status || rangeStatus(r.today, r.baseline_low, r.baseline_high);
  return reading("rhr", "Resting heart rate", has ? num(r.today) : "–", has ? "bpm" : "", has ? status : null,
    has && hasRange ? { pct: trackPosition(r.today, r.baseline_low, r.baseline_high) } : null,
    [!has ? "No reading for this day." : null, has ? (hasRange ? `Your range ${range(r.baseline_low, r.baseline_high)} bpm` : NEEDS_HISTORY) : null]);
}

function sleepReading(sl) {
  sl = sl || {};
  const has = nz(sl.duration_s);
  const needs = nz(sl.need_s) && sl.need_s > 0;
  const quality = sl.quality ? humanize(sl.quality).toLowerCase() : "";
  return reading("sleep", "Sleep", has ? dur(sl.duration_s) : "–", "", has || nz(sl.score) ? sl.status : null,
    has && needs ? { pct: trackPosition(sl.duration_s, sl.need_s * SLEEP_BAND.low, sl.need_s * SLEEP_BAND.high) } : null,
    [!has && !nz(sl.score) ? "No sleep recorded." : null,
      nz(sl.score) ? `Score ${num(sl.score)}${quality ? `, ${quality}` : ""}` : null,
      needs ? `Need ${dur(sl.need_s)}${nz(sl.duration_pct_of_need) ? `, you slept ${num(sl.duration_pct_of_need)}% of it` : ""}` : null]);
}

function loadReading(l) {
  l = l || {};
  const has = nz(l.ratio);
  return reading("load", "Training load, last 10 days", has ? num(l.ratio, 2) : "–", has ? "× usual" : "", has ? l.status : null,
    has ? { pct: trackPosition(l.ratio, LOAD_BAND.low, LOAD_BAND.high) } : null,
    [!has ? "Not enough training history yet." : null, has ? `Usual range ${LOAD_BAND.low} to ${LOAD_BAND.high}` : null]);
}

/** The four readings of one recovery object (any part may be null). */
export const readings = (rec) => (rec ? [hrvReading(rec.hrv), rhrReading(rec.resting_hr), sleepReading(rec.sleep), loadReading(rec.load)] : []);

/** True when the object holds at least one real reading. */
export const hasReadings = (rec) => !!rec && [rec.hrv?.avg_3night, rec.hrv?.last_night, rec.resting_hr?.today, rec.sleep?.duration_s, rec.sleep?.score, rec.load?.ratio].some(nz);

const VERDICT = {
  go: { word: "Go", tone: "go" },
  steady: { word: "Steady", tone: "steady" },
  easy: { word: "Easy", tone: "easy" },
};
/** The hero: the big word, its tone and the sentence from the data. Unknown or missing verdicts become a calm "not enough data". */
export function verdictView(rec) {
  const v = rec?.verdict;
  const known = v && VERDICT[v.level];
  const score = rec?.readiness?.score;
  if (known) return { level: v.level, tone: known.tone, word: known.word, text: v.text || "", score: nz(score) ? score : null };
  return { level: "unknown", tone: "unknown", word: "Not enough data", score: null, text: v?.text || "There are too few readings to say how recovered you are." };
}

/** "Last 14 days" series from summary.recovery_days up to the selected day (oldest first). */
export function trendSeries(recDays, day, n = 14) {
  const list = (recDays || []).filter((r) => r && (!day || r.date <= day)).slice(-n);
  const col = (get) => list.map((r) => { const v = get(r); return nz(v) ? v : null; });
  const mk = (value, lo, hi) => {
    const values = col(value);
    return { values, lo: col(lo), hi: col(hi), count: values.filter((v) => v !== null).length };
  };
  return {
    dates: list.map((r) => r.date),
    hrv: mk((r) => r.hrv?.last_night, (r) => r.hrv?.baseline_low, (r) => r.hrv?.baseline_high),
    rhr: mk((r) => r.resting_hr?.today, (r) => r.resting_hr?.baseline_low, (r) => r.resting_hr?.baseline_high),
  };
}
/** One-line range text for a chart heading from the newest day that has a band, or "". */
export function bandText(s, unit) {
  for (let i = s.lo.length - 1; i >= 0; i--) if (s.lo[i] !== null && s.hi[i] !== null) return `Your range ${range(s.lo[i], s.hi[i])} ${unit}`;
  return "";
}

/** This week against last week: rows of { label, now, before } (strings), or null when the summary has no week block. */
export function weekRows(acts) {
  const a = acts?.this_week, b = acts?.last_week;
  if (!a && !b) return null;
  const pick = (w, f) => (w ? f(w) : "–");
  return [
    { label: "Workouts", now: pick(a, (w) => num(w.workouts)), before: pick(b, (w) => num(w.workouts)) },
    { label: "Time", now: pick(a, (w) => dur(w.seconds)), before: pick(b, (w) => dur(w.seconds)) },
    { label: "Training load", now: pick(a, (w) => num(w.load)), before: pick(b, (w) => num(w.load)) },
  ];
}
export const weekIsEmpty = (acts) => !(acts?.this_week?.workouts || acts?.last_week?.workouts);

/** One workout as a row: name, a line of numbers, and the Garmin type key for the badge. */
export function workoutRow(a, stats, { withDate = false } = {}) {
  const st = stats?.[String(a.activityId)] || {};
  const parts = [nz(actTime(a)) && actTime(a) > 0 ? dur(actTime(a)) : null, a.distance > 0 ? dist(a.distance) : null];
  const detail = [
    nz(st.swim_pace_100m_s) ? `Pace ${dur(st.swim_pace_100m_s, "clock")} /100 m` : null,
    nz(st.pace_s_per_km) && st.pace_s_per_km > 0 ? `Pace ${pace(1000 / st.pace_s_per_km)} ${paceUnit()}` : null,
    nz(a.averageHR) ? `Average heart rate ${num(a.averageHR)} bpm` : null,
  ].filter(Boolean);
  return { id: a.activityId ?? `${a.startTimeLocal}`, type: a.type, name: a.activityName || humanize(a.type) || "Workout", date: withDate ? actDate(a) : null,
    meta: parts.filter(Boolean).join(", "), detail: detail.join(", ") };
}

/** Workouts on `day`, or (none) the newest earlier one. Works on any order of the list. */
export function workoutsFor(activities, day) {
  const list = (activities || []).filter((a) => a && a.startTimeLocal);
  const sameDay = list.filter((a) => actDate(a) === day).sort((x, y) => x.startTimeLocal.localeCompare(y.startTimeLocal));
  const earlier = list.filter((a) => actDate(a) < day).sort((x, y) => y.startTimeLocal.localeCompare(x.startTimeLocal));
  return { today: sameDay, latest: sameDay.length ? null : earlier[0] || null };
}

/** Today's sessions from the Schedule planner (never throws: a planner problem hides the card, nothing else). */
export function todaysPlan(day, level) {
  try {
    const plan = buildSchedule({ state: schedState(), today: day });
    const d = plan.days.find((x) => x.i === 0);
    if (!d) return null;
    const items = d.items.filter((it) => !it.skipped);
    const need = items.filter((it) => !it.optional);
    const line = planLine(level, {
      required: need.length, remaining: need.filter((it) => !it.done).length,
      hasHard: need.some((it) => !it.done && (it.hard || it.role === "quality" || String(it.kind).startsWith("lift"))),
    });
    return { items: items.map((it) => ({ kind: it.kind, title: sessionTitle(it), minutes: (it.done && it.done.minutes) || it.minutes || 0, done: !!it.done, optional: !!it.optional })), line };
  } catch {
    return null;
  }
}
