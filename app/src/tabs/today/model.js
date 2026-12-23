// Today tab: everything that is worked out from `summary` before drawing. Pure (no DOM, no JSX), so node:test covers it.
// Every function accepts null or partial input and returns something drawable (or null). Nothing here throws on missing data.
import { SCHEDULE_TYPE } from "../../lib/icons.js";
import { sessionTitle } from "../../lib/schedule.js";
import { actDate, actTime, addDays, dist, dur, fmtDay, hasDayData, humanize, mondayOf, nz, num, pace, paceUnit, relDay } from "../../lib/util.js";
import { planLine } from "../../lib/today-copy.js";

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

/** One fact beside the dial: short label, value with its unit, the status in words, and what a screen reader hears. */
function reading(kind, label, name, value, status, note = null) {
  const word = status ? STATUS_WORD[status] : null;
  return { kind, label, value: value ?? "–", status: note || word || (value === null ? "No reading" : ""), level: statusLevel(kind, status), name: [name, value ?? "no reading", note, word && word.toLowerCase()].filter(Boolean).join(", ") };
}

/** The four facts of one recovery object: HRV, resting heart rate, sleep, training load (any part may be null). */
export function readings(rec) {
  if (!rec) return [];
  const h = rec.hrv || {}, r = rec.resting_hr || {}, sl = rec.sleep || {}, l = rec.load || {};
  const avg = nz(h.avg_3night), hrv = avg ? h.avg_3night : h.last_night;
  return [
    reading("hrv", "HRV", avg ? "HRV, 3-night average" : "HRV, last night", nz(hrv) ? `${num(hrv, Number.isInteger(hrv) ? 0 : 1)} ms` : null, nz(hrv) ? h.status || rangeStatus(hrv, h.baseline_low, h.baseline_high) : null),
    reading("rhr", "Resting HR", "Resting heart rate", nz(r.today) ? `${num(r.today)} bpm` : null, nz(r.today) ? r.status || rangeStatus(r.today, r.baseline_low, r.baseline_high) : null),
    reading("sleep", "Sleep", "Sleep", nz(sl.duration_s) ? dur(sl.duration_s) : null, sl.status, nz(sl.score) ? `Score ${num(sl.score)}` : null),
    reading("load", "Load", "Training load against usual", nz(l.ratio) ? `${num(l.ratio, 2)}×` : null, nz(l.ratio) ? l.status : null),
  ];
}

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
/** "usual 44 to 66 ms" for a chart heading from the newest day that has a band, or "". */
export function bandText(s, unit) {
  for (let i = s.lo.length - 1; i >= 0; i--) if (s.lo[i] !== null && s.hi[i] !== null) return `usual ${range(s.lo[i], s.hi[i])} ${unit}`;
  return "";
}

const minutes = (a) => Math.round(actTime(a) / 60);
/** Garmin records some climbs and the plan expects a tick: a recorded climb counts as the planned one. */
const recorded = (it, acts) => it.kind === "climb" && acts.some((a) => /climb|bould/.test(a.type));

/** Monday to Sunday for the board: what was done, and from today on what is still planned. null when there is nothing at all. */
export function weekBoard(activities, plan, today) {
  const monday = mondayOf(today);
  const days = [...Array(7).keys()].map((i) => {
    const date = addDays(monday, i);
    const acts = (activities || []).filter((a) => a?.startTimeLocal && actDate(a) === date).sort((x, y) => x.startTimeLocal.localeCompare(y.startTimeLocal));
    const items = (date >= today && plan?.days.find((d) => d.date === date)?.items) || [];
    const left = items.filter((it) => !it.skipped && (!it.done || it.done.manual) && !recorded(it, acts));
    const blocks = [
      ...acts.map((a) => ({ type: a.type, minutes: minutes(a), done: true, name: humanize(a.type) })),
      ...left.map((it) => ({ type: SCHEDULE_TYPE[it.kind], minutes: it.done?.minutes || it.minutes || 0, done: !!it.done, name: sessionTitle(it) })),
    ];
    const words = blocks.map((b) => `${b.name} ${b.minutes} minutes${b.done ? "" : ", planned"}`);
    return { key: date, name: fmtDay(date, { weekday: "short" }), today: date === today, blocks, total: blocks.reduce((n, b) => n + b.minutes, 0), label: `${fmtDay(date)}: ${words.join("; ") || "rest"}` };
  });
  return days.some((d) => d.blocks.length) ? days : null;
}

/** "4h 39m done, 8h 24m last week", or "" without a week block. */
export function weekLine(acts) {
  const a = acts?.this_week, b = acts?.last_week;
  return [a && `${dur(a.seconds || 0)} done`, b && `${dur(b.seconds || 0)} last week`].filter(Boolean).join(", ");
}

/** One workout as a row: name, a line of numbers, its time, and the Garmin type key for the badge. */
export function workoutRow(a, stats, { withDate = false } = {}) {
  const st = stats?.[String(a.activityId)] || {};
  const detail = [
    withDate ? fmtDay(actDate(a)) : null,
    a.distance > 0 ? dist(a.distance) : null,
    nz(st.swim_pace_100m_s) ? `${dur(st.swim_pace_100m_s, "clock")} /100 m` : null,
    nz(st.pace_s_per_km) && st.pace_s_per_km > 0 ? `${pace(1000 / st.pace_s_per_km)} ${paceUnit()}` : null,
    nz(a.averageHR) ? `${num(a.averageHR)} bpm` : null,
  ].filter(Boolean);
  return { id: a.activityId ?? `${a.startTimeLocal}`, type: a.type, name: a.activityName || humanize(a.type) || "Workout", time: actTime(a) > 0 ? dur(actTime(a)) : "", detail: detail.join(", ") };
}

/** Workouts on `day`, or (none) the newest earlier one. Works on any order of the list. */
export function workoutsFor(activities, day) {
  const list = (activities || []).filter((a) => a && a.startTimeLocal);
  const sameDay = list.filter((a) => actDate(a) === day).sort((x, y) => x.startTimeLocal.localeCompare(y.startTimeLocal));
  const earlier = list.filter((a) => actDate(a) < day).sort((x, y) => y.startTimeLocal.localeCompare(x.startTimeLocal));
  return { today: sameDay, latest: sameDay.length ? null : earlier[0] || null };
}

/** Today's sessions that are not among the day's recorded workouts, and a line of advice. `plan` = state/plan.js; null without one. */
export function todaysPlan(plan, level, acts = []) {
  const d = plan?.days.find((x) => x.i === 0);
  if (!d) return null;
  const items = d.items.filter((it) => !it.skipped);
  const isDone = (it) => !!it.done || recorded(it, acts);
  const need = items.filter((it) => !it.optional), open = need.filter((it) => !isDone(it));
  const line = planLine(level, { required: need.length, remaining: open.length, hasHard: open.some((it) => it.hard || it.role === "quality" || String(it.kind).startsWith("lift")) });
  return {
    items: items.filter((it) => (!it.done || it.done.manual) && !recorded(it, acts)).map((it) => ({ kind: it.kind, title: sessionTitle(it), minutes: it.done?.minutes || it.minutes || 0, done: !!it.done, optional: !!it.optional })),
    line: level === "go" && open.length ? "" : line, // the verdict above already says "train as planned"
  };
}

/** The verdict as a big closing sentence and the reason before it: "HRV is below your range." + "Take it easy." */
export function splitVerdict(text) {
  const parts = String(text || "").trim().split(/(?<=\.)\s+/).filter(Boolean);
  return { say: parts.pop() || "", why: parts.join(" ") };
}

/** Which day the tab shows, with its recovery record: { dates, viewDay, rec }. */
export function pickDay(d, wanted) {
  const sum = d?.summary;
  const recDays = Array.isArray(sum?.recovery_days) ? sum.recovery_days : [];
  const dates = recDays.length ? recDays.map((r) => r.date) : (d?.days || []).filter(hasDayData).map((x) => x.date);
  const viewDay = dates.includes(wanted) ? wanted : dates[dates.length - 1] || null;
  const rec = recDays.find((r) => r.date === viewDay) || (sum?.recovery && sum.recovery.date === viewDay ? sum.recovery : null);
  return { recDays, dates, viewDay, rec };
}

/** The header: weekday, date, and the field colour that follows the verdict. */
export function todayHead(d, wanted) {
  const { viewDay, rec } = pickDay(d, wanted);
  if (!viewDay) return { title: "Today", sub: "", field: "unknown" };
  const date = fmtDay(viewDay, { day: "numeric", month: "long" });
  return { title: fmtDay(viewDay, { weekday: "long" }), sub: relDay(viewDay) === "Yesterday" ? `Yesterday, ${date}` : date, field: hasReadings(rec) ? verdictView(rec).level : "unknown" };
}
