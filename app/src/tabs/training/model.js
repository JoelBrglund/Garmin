// Training tab, fitness side: the verdict, the glance tiles, load, and the series for the fitness charts.
// Pure (no DOM, no JSX). Reads `summary` (docs/DATA.md) and, for per-day or per-session series, the raw days and activities.
// Every part may be null: functions return null, [] or a calm default, and never NaN or undefined text.
import { FOCUS_TARGETS } from "../../lib/config.js";
import { actColorVar, actDate, addDays, avg, dur, fmtDay, humanize, localToday, metric, num } from "../../lib/util.js";
import { swimPer100, swimUnit } from "./log-model.js";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const last = (vals) => { for (let i = vals.length - 1; i >= 0; i--) if (isNum(vals[i])) return vals[i]; return null; };

export const RANGES = [{ value: 30, label: "30 days" }, { value: 90, label: "90 days" }, { value: 180, label: "6 months" }, { value: 365, label: "1 year" }];

/** The day the charts end on: the latest day with data, else today. */
export const anchorDay = (data) => data?.summary?.as_of || localToday();
export const rangeFrom = (data, range) => addDays(anchorDay(data), -(range - 1));

/* ---------- verdict ---------- */
const LEVEL = { good: "good", warning: "warning", critical: "critical", serious: "serious" };
const SIGNAL_WORD = { up: "Improving", flat: "Steady", down: "Slipping" };
const SIGNAL_LEVEL = { up: "good", flat: "", down: "warning" };

/** The answer to "am I getting fitter": the status word, the reason and how many signals point each way. null without a status. */
export function verdictModel(sum) {
  const st = sum?.training?.status;
  if (!st || !st.label) return null;
  const signals = Array.isArray(st.signals) ? st.signals : [];
  const count = (v) => signals.filter((x) => x.verdict === v).length;
  const counts = { n: signals.length, up: count("up"), flat: count("flat"), down: count("down") };
  return {
    key: st.key, label: st.label, level: LEVEL[st.tone] || "", reason: st.reason || "", counts,
    line: counts.n ? `${counts.up} of ${counts.n} signals improving, ${counts.flat} steady, ${counts.down} slipping.` : "",
    signals: signals.map((x) => ({ key: x.key, label: x.label, word: SIGNAL_WORD[x.verdict] || "Steady", level: SIGNAL_LEVEL[x.verdict] || "", detail: x.detail || "" })),
    hasSwimSignal: signals.some((x) => x.key === "swimVo2"),
  };
}

/* ---------- glance tiles ---------- */
/** "Up 2.5 on the previous 4 weeks": word + tone + the rest, from a trend {diff, verdict}. null trend gives "No trend yet". */
export function trendView(t, digits = 1) {
  if (!t || !isNum(t.diff)) return { word: "", level: "", rest: "No trend yet" };
  const d = num(Math.abs(t.diff), digits);
  if (t.verdict === "up") return { word: `Up ${d}`, level: "good", rest: "on the previous 4 weeks" };
  if (t.verdict === "down") return { word: `Down ${d}`, level: "warning", rest: "on the previous 4 weeks" };
  return { word: "Steady", level: "", rest: "against the previous 4 weeks" };
}
const asOfText = (m) => (m?.stale && m.as_of ? `As of ${fmtDay(m.as_of, { day: "numeric", month: "short" })}` : "");
const lines = (...l) => l.filter(Boolean);
const tail = (vals, n) => vals.slice(-n);

function fitnessAgeNote(fa) {
  if (!isNum(fa.actual_age)) return "";
  const gap = isNum(fa.years_younger) ? fa.years_younger : isNum(fa.fitness_age) ? fa.actual_age - fa.fitness_age : null;
  if (gap === null) return "";
  return Math.abs(gap) >= 0.1 ? `${num(Math.abs(gap), 1)} years ${gap > 0 ? "younger" : "older"} than your actual age of ${num(fa.actual_age)}` : `Same as your actual age of ${num(fa.actual_age)}`;
}

export const kgText = (kg) => (metric() ? `${num(kg, 1)} kg` : `${num(kg * 2.20462, 1)} lb`);
const kgUnit = () => (metric() ? "kg" : "lb");
const kgVal = (kg) => num(metric() ? kg : kg * 2.20462, 1);

/** Weight readings from the raw days: [{ date, kg }] oldest first. */
export const weightReadings = (data) => (data?.days || []).filter((d) => isNum(d.weightKg) && d.weightKg > 0).map((d) => ({ date: d.date, kg: d.weightKg }));

/** Swims with a pace: [{ date, id, pace (s per 100 m or yd), swolf, distance }] oldest first, from summary stats and the raw activities. */
export function swimSessions(data) {
  const stats = data?.summary?.activities?.stats || {};
  return (data?.activities || []).filter((a) => /swim/.test(a.type || "")).map((a) => {
    const st = stats[String(a.activityId)] || {};
    const sec = st.swim_pace_100m_s ?? (a.averageSpeed > 0 ? 100 / a.averageSpeed : null);
    const swolf = st.swolf ?? (a.averageSwolf || null);
    return { date: actDate(a), id: String(a.activityId), pace: isNum(sec) && sec > 0 ? swimPer100(sec) : null, swolf: isNum(swolf) && swolf > 0 ? swolf : null, distance: st.distance_m ?? a.distance ?? null };
  }).filter((x) => x.pace !== null).sort((x, y) => x.date.localeCompare(y.date));
}

/**
 * The tiles of "At a glance", 0 to 7: { id (also the fold id), label, value, unit, trend, notes[], spark: { values, name } }.
 * A tile exists only when it has a value.
 */
export function glanceTiles(data) {
  const f = data?.summary?.fitness;
  const sum = data?.summary;
  const tiles = [];
  const vo2 = (id, label, m, extra, unit) => {
    if (!m || !isNum(m.value)) return;
    tiles.push({ id, label, value: num(m.value, unit ? 2 : 1), unit: unit || "ml/kg/min", trend: trendView(m.trend, unit ? 2 : 1), notes: lines(asOfText(m), extra), points: m.points || [] });
  };
  if (f) {
    vo2("tr-run-vo2", "Running VO2 max", f.vo2_run, "");
    const sp = f.vo2_swim;
    if (sp && isNum(sp.value)) {
      const pool = isNum(sp.pool_m) && sp.pool_m > 0 ? sp.pool_m : null;
      vo2("tr-swim-vo2", "Swim VO2 max", { ...sp, points: (sp.points || []).filter((p) => !pool || p.pool_m === pool) }, pool ? `${pool} m pool` : "");
    }
    vo2("tr-eff", "Running efficiency", f.run_efficiency, "", "m/beat");
  }
  tiles.forEach((t) => { t.spark = { values: tail(t.points.map((p) => (isNum(p.line) ? p.line : p.value)), 40), name: t.label, digits: t.unit === "m/beat" ? 2 : 1 }; delete t.points; });
  const swims = swimSessions(data);
  if (swims.length) {
    const lastSwim = swims[swims.length - 1];
    const ls = f?.last_swim;
    tiles.push({
      id: "tr-swim-pace", label: "Swim pace", value: dur(lastSwim.pace, "clock"), unit: swimUnit(), trend: null,
      notes: lines(`last swim ${fmtDay(ls?.date || lastSwim.date, { day: "numeric", month: "short" })}`),
      spark: { values: tail(swims.map((_, i) => 100 / avg(swims.slice(Math.max(0, i - 4), i + 1).map((x) => x.pace))), 24), name: "Swim pace, average of 5 swims, faster is higher", kind: "pace", minSpan: 10 / lastSwim.pace },
    });
  }
  const weeks = sum?.activities?.weeks;
  const load7 = sum?.training?.load?.total_7d, avg4 = sum?.training?.load?.total_weekly_avg_28d;
  const weekLoads = Array.isArray(weeks) ? weeks.slice(-12).map((w) => w.load || 0) : [];
  if (load7 > 0 || weekLoads.some((v) => v > 0)) {
    tiles.push({
      id: "tr-load", label: "Weekly load", value: num(load7 > 0 ? load7 : last(weekLoads)), unit: load7 > 0 ? "last 7 days" : "this week", trend: null,
      notes: lines(avg4 > 0 ? `4-week average ${num(avg4)}` : ""), spark: { values: weekLoads, name: "Training load per week", digits: 0 },
    });
  }
  const fa = f?.fitness_age;
  if (fa && isNum(fa.fitness_age)) {
    tiles.push({ id: "tr-age", label: "Fitness age", value: num(fa.fitness_age, 1), unit: "years", trend: null, notes: lines(fitnessAgeNote(fa)), spark: null });
  }
  const w = f?.weight, readings = weightReadings(data);
  const wLatest = isNum(w?.latest_kg) ? w.latest_kg : readings.length ? readings[readings.length - 1].kg : null;
  if (wLatest !== null) {
    const ch = isNum(w?.change_30d_kg) ? w.change_30d_kg : null;
    const note = ch === null ? "" : Math.abs(ch) < 0.05 ? "Steady over 30 days" : `${ch < 0 ? "Down" : "Up"} ${kgText(Math.abs(ch))} in 30 days`;
    tiles.push({ id: "tr-weight", label: "Weight", value: kgVal(wLatest), unit: kgUnit(), trend: null, notes: lines(note), spark: { values: tail(readings.map((r) => (metric() ? r.kg : r.kg * 2.20462)), 60), name: "Weight", digits: 1 } });
  }
  return tiles;
}

/* ---------- load ---------- */
/** Plain words for the load ratio (this week against the 4-week weekly average). The band is Garmin's usual 0.8 to 1.5. */
export const RATIO_BAND = { lo: 0.8, hi: 1.5, max: 2 };
export function ratioWord(r) {
  if (!isNum(r)) return null;
  return r < RATIO_BAND.lo ? { text: "Lighter than your average", level: "" } : r > RATIO_BAND.hi ? { text: "Heavier than your average", level: "warning" } : { text: "Close to your average", level: "good" };
}
/** One word for the poster number: under the usual band is Ready (fresh), inside it Building, above it Overdoing it. Levels follow ratioWord. */
export function readiness(r) {
  if (!isNum(r)) return null;
  return r < RATIO_BAND.lo ? { text: "Ready", level: "" } : r > RATIO_BAND.hi ? { text: "Overdoing it", level: "warning" } : { text: "Building", level: "good" };
}
const POSITION = { below: "Below", within: "Within", above: "Above" };
const FOCUS_COLOR = Object.fromEntries(FOCUS_TARGETS.map((t) => [t.key === "an" ? "anaerobic" : t.key, t.colorVar]));
const TYPE_FALLBACK = ["--s1", "--s2", "--s3", "--s4", "--o3", "--o1"];

/** The Load section. null when there is no training block at all. */
export function loadModel(sum) {
  const t = sum?.training;
  if (!t) return null;
  const l = t.load || {};
  const byType = Object.entries(t.cardio_load_by_type_28d || {}).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
  const focus = t.focus_28d;
  const hasFocus = focus && focus.total > 0 && Array.isArray(focus.parts);
  return {
    last7: isNum(l.total_7d) ? num(l.total_7d) : null, last7Cardio: isNum(l.cardio_7d) ? num(l.cardio_7d) : null,
    avg: isNum(l.total_weekly_avg_28d) ? num(l.total_weekly_avg_28d) : null, avgCardio: isNum(l.cardio_weekly_avg_28d) ? num(l.cardio_weekly_avg_28d) : null,
    ratio: isNum(l.ratio) ? l.ratio : null, ratioText: isNum(l.ratio) ? `${num(l.ratio, 2)}×` : null, word: ratioWord(l.ratio),
    types: byType.map(([type, value], i) => ({ type, label: humanize(type), value, color: actColorVar(type) || TYPE_FALLBACK[i % TYPE_FALLBACK.length] })),
    focus: hasFocus ? focus.parts.map((p) => ({
      key: p.key, label: p.label, load: num(p.load), share: p.share, percent: num(p.share * 100), lo: p.usual_low, hi: p.usual_high, color: FOCUS_COLOR[p.key] || "--s1",
      text: `${POSITION[p.position] || "Within"} the usual range of ${num(p.usual_low * 100)} to ${num(p.usual_high * 100)}%`,
    })) : null,
    hasAny: [l.total_7d, l.ratio].some(isNum) || byType.length > 0 || !!hasFocus,
  };
}

/* ---------- series for the fitness charts (all filtered to the chosen range) ---------- */
const inRange = (p, from) => p.date >= from;
/** Points with a raw value (dots) and the smoothed line, from fitness.*.points. */
function pointSeries(points, from) {
  const pts = (points || []).filter((p) => inRange(p, from) && isNum(p.value));
  return { dates: pts.map((p) => p.date), raw: pts.map((p) => p.value), line: pts.map((p) => (isNum(p.line) ? p.line : p.value)), n: pts.length };
}
export function fitnessSeries(data, range) {
  const f = data?.summary?.fitness;
  const from = rangeFrom(data, range);
  const run = pointSeries(f?.vo2_run?.points, from);
  const eff = pointSeries(f?.run_efficiency?.points, from);
  // Swims: a pool with fewer than 3 swims in view would only add stray dots, so it is left out when another pool has enough.
  const swimAll = (f?.vo2_swim?.points || []).filter((p) => inRange(p, from) && isNum(p.value));
  const byPool = new Map();
  swimAll.forEach((p) => byPool.set(p.pool_m, (byPool.get(p.pool_m) || 0) + 1));
  const keep = new Set([...byPool].filter(([, n]) => n >= 3).map(([pool]) => pool));
  const swim = keep.size ? swimAll.filter((p) => keep.has(p.pool_m)) : swimAll;
  const pools = [...new Set(swim.map((p) => p.pool_m))].sort((x, y) => y - x);
  const swimVo2 = { dates: swim.map((p) => p.date), pools: pools.map((pool) => ({ pool, label: pool ? `${pool} m pool` : "Open water", line: swim.map((p) => (p.pool_m === pool ? (isNum(p.line) ? p.line : p.value) : null)) })), n: swim.length };
  const sessions = swimSessions(data).filter((x) => inRange(x, from));
  const weights = weightReadings(data).filter((x) => inRange(x, from));
  return {
    from, run, eff, swimVo2,
    swimPace: { dates: sessions.map((x) => x.date), values: sessions.map((x) => x.pace), n: sessions.length },
    swolf: { dates: sessions.filter((x) => x.swolf).map((x) => x.date), values: sessions.filter((x) => x.swolf).map((x) => x.swolf), n: sessions.filter((x) => x.swolf).length },
    weight: { dates: weights.map((x) => x.date), values: weights.map((x) => (metric() ? x.kg : x.kg * 2.20462)), n: weights.length },
  };
}

/** Which fitness folds exist at all (over the whole history, not just the range), so a short range shows an empty fold, not none. */
export function fitnessFolds(data) {
  const f = data?.summary?.fitness;
  const ok = (m) => Array.isArray(m?.points) && m.points.length > 0;
  const swims = swimSessions(data);
  return {
    runVo2: ok(f?.vo2_run), swimVo2: ok(f?.vo2_swim), eff: ok(f?.run_efficiency), swimPace: swims.length > 0, swolf: swims.some((x) => x.swolf),
    age: !!f?.fitness_age && isNum(f.fitness_age.fitness_age), weight: weightReadings(data).length > 0,
  };
}

export function ageRows(fa) {
  if (!fa) return [];
  const rows = [
    ["Actual age", isNum(fa.actual_age) ? `${num(fa.actual_age)} years` : null],
    ["Previous fitness age", isNum(fa.previous) && fa.previous !== fa.fitness_age ? `${num(fa.previous, 1)} years` : null],
    ["Vigorous days per week", isNum(fa.vigorous_days_per_week) ? num(fa.vigorous_days_per_week, 1) : null],
    ["Vigorous minutes per week", isNum(fa.vigorous_minutes_per_week) ? num(fa.vigorous_minutes_per_week) : null],
    ["Resting heart rate", isNum(fa.resting_hr) ? `${num(fa.resting_hr)} bpm` : null],
    ["BMI", isNum(fa.bmi) ? `${num(fa.bmi, 1)}${isNum(fa.bmi_target) ? `, target ${num(fa.bmi_target, 1)}` : ""}` : null],
  ];
  return rows.filter(([, v]) => v !== null);
}

/** Smallest and largest of a list (ignoring gaps) for the sparkline's screen-reader text. */
export const spread = (vals) => { const v = vals.filter(isNum); return v.length ? [Math.min(...v), Math.max(...v)] : null; };

/** The header: the training status as the title. */
export function trainingHead(sum) {
  const v = verdictModel(sum);
  return v ? { title: v.label, sub: `Estimate. ${v.line}`.replace(/\.? ?$/, "") } : { title: "Training", sub: "" };
}
