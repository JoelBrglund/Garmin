// Training tab, activity side: rows, week groups, filters and the detail sheet. Pure (no DOM, no JSX), so node:test covers it.
// Every function accepts missing input and returns something drawable. Numbers come from `summary.activities.stats` when present;
// without a summary they are worked out from the raw activity so the log still works.
import { actColorVar, actDate, actTime, addDays, clockStr, dur, elev, fmtDay, humanize, isRide, isSwim, localToday, metric, mondayOf, num, nz, temp, weight } from "../../lib/util.js";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
export const plural = (n, word) => `${num(n)} ${word}${n === 1 ? "" : "s"}`;

/** The numbers of one activity, from summary.activities.stats[id] or (without a summary) from the raw activity. */
export function statsOf(a, stats) {
  const st = stats && stats[String(a.activityId)];
  if (st) return st;
  const swim = isSwim(a), ride = isRide(a);
  const kind = a.type === "strength_training" ? "strength" : swim ? "swim" : /run/.test(a.type || "") ? "run" : ride ? "ride" : "other";
  const speed = a.averageSpeed > 0 ? a.averageSpeed : null;
  return {
    kind, time_s: actTime(a), distance_m: a.distance > 0 ? a.distance : null, avg_hr: a.averageHR || null,
    pace_s_per_km: speed && !swim && !ride && a.distance > 0 ? 1000 / speed : null,
    speed_kmh: speed && ride ? speed * 3.6 : null,
    swim_pace_100m_s: speed && swim ? 100 / speed : null, swolf: a.averageSwolf || null,
    load: nz(a.activityTrainingLoad) ? a.activityTrainingLoad : null, aerobic_effect: nz(a.aerobicTrainingEffect) ? a.aerobicTrainingEffect : null, hevy: null,
  };
}

/* ---------- formatting that splits a number from its unit (the unit is drawn small) ---------- */
const cell = (label, value, unit = "") => (value === null || value === undefined || value === "–" ? null : { label, value, unit });
export function distParts(m) {
  if (!(m > 0)) return null;
  if (metric()) return m < 1000 ? { value: num(m), unit: "m" } : { value: num(m / 1000, 2), unit: "km" };
  const mi = m / 1609.344;
  return mi < 0.1 ? { value: num(m * 3.28084), unit: "ft" } : { value: num(mi, 2), unit: "mi" };
}
const distCell = (m) => { const d = distParts(m); return d && cell("Distance", d.value, d.unit); };
const timeCell = (s) => (isNum(s) && s > 0 ? cell("Time", dur(s, "clock")) : null);
const hrCell = (v) => (v > 0 ? cell("Heart rate", num(v), "bpm") : null);
/** Seconds per 100 m (or per 100 yd) from the data's seconds per 100 m. */
export const swimPer100 = (sec) => (isNum(sec) ? (metric() ? sec : sec * 0.9144) : null);
export const swimUnit = () => (metric() ? "/100 m" : "/100 yd");
const paceCell = (secPerKm) => (secPerKm > 0 ? cell("Pace", dur(metric() ? secPerKm : secPerKm * 1.609344, "clock"), metric() ? "/km" : "/mi") : null);
const speedCell = (kmh) => (kmh > 0 ? cell("Speed", num(metric() ? kmh : kmh / 1.609344, 1), metric() ? "km/h" : "mph") : null);
const volumeCell = (kg) => (kg > 0 ? (metric() ? cell("Volume", num(kg / 1000, 1), "t") : cell("Volume", num(kg * 2.20462), "lb")) : null);

/** Up to four numbers that matter for this sport (the log row shows them, the sheet leads with them). */
export function keyStats(a, stats) {
  const st = statsOf(a, stats);
  let list;
  if (st.kind === "strength") {
    const hv = st.hevy;
    list = hv ? [timeCell(st.time_s), cell("Exercises", num(hv.exercises)), cell("Hard sets", num(hv.hard_sets)), volumeCell(hv.volume_kg)]
      : [timeCell(st.time_s), a.totalSets ? cell("Sets", num(a.activeSets ?? a.totalSets)) : null, a.totalReps ? cell("Reps", num(a.totalReps)) : null, hrCell(st.avg_hr)];
  } else if (st.kind === "swim") {
    const p = swimPer100(st.swim_pace_100m_s);
    list = [distCell(st.distance_m), timeCell(st.time_s), p > 0 ? cell(`Pace ${swimUnit()}`, dur(p, "clock")) : null, st.swolf > 0 ? cell("SWOLF", num(st.swolf)) : hrCell(st.avg_hr)];
  } else if (st.kind === "ride") {
    list = [distCell(st.distance_m), timeCell(st.time_s), speedCell(st.speed_kmh), hrCell(st.avg_hr)];
  } else if (st.kind === "run" || st.distance_m > 0) {
    list = [distCell(st.distance_m), timeCell(st.time_s), paceCell(st.pace_s_per_km), hrCell(st.avg_hr)];
  } else {
    list = [timeCell(st.time_s), hrCell(st.avg_hr), nz(st.load) ? cell("Training load", num(st.load)) : null, nz(st.aerobic_effect) ? cell("Aerobic effect", num(st.aerobic_effect, 1)) : null];
  }
  return list.filter(Boolean).slice(0, 4);
}

/* ---------- the log ---------- */
export function rowModel(a, stats) {
  const name = a.activityName || humanize(a.type);
  const type = humanize(a.type);
  return {
    id: String(a.activityId), type: a.type, name,
    when: `${fmtDay(actDate(a))}, ${clockStr(a.startTimeLocal)}`,
    meta: [name.toLowerCase() === type.toLowerCase() ? "" : type, a.locationName || ""].filter(Boolean).join(", "),
    stats: keyStats(a, stats),
  };
}

const dayText = (d) => fmtDay(d, { day: "numeric", month: "short" });
export function weekLabel(monday) {
  const now = mondayOf(localToday());
  return monday === now ? "This week" : monday === addDays(now, -7) ? "Last week" : `${dayText(monday)} to ${dayText(addDays(monday, 6))}`;
}
export function weekSummary(g) {
  return [plural(g.count, "workout"), dur(g.seconds), g.distance > 0 ? distText(g.distance) : "", g.load > 0 ? `load ${num(g.load)}` : ""].filter(Boolean).join(", ");
}
export function distText(m) { const d = distParts(m); return d ? `${d.value} ${d.unit}` : ""; }

/** Activities grouped by Monday-to-Sunday week, newest first, each group with its own totals. */
export function groupByWeek(acts) {
  const groups = new Map();
  [...(acts || [])].sort((x, y) => String(y.startTimeLocal).localeCompare(String(x.startTimeLocal))).forEach((a) => {
    const w = mondayOf(actDate(a));
    if (!groups.has(w)) groups.set(w, []);
    groups.get(w).push(a);
  });
  return [...groups].map(([monday, list]) => ({
    monday, label: weekLabel(monday), acts: list, count: list.length,
    seconds: list.reduce((t, a) => t + actTime(a), 0), distance: list.reduce((t, a) => t + (a.distance > 0 ? a.distance : 0), 0),
    load: list.reduce((t, a) => t + (a.activityTrainingLoad > 0 ? a.activityTrainingLoad : 0), 0),
    types: [...new Set(list.map((a) => a.type))],
  }));
}
export const SHOWN_WEEKS = 4;

/** Filter chips: every type that occurs, most frequent first. */
export function typeCounts(acts) {
  const counts = new Map();
  (acts || []).forEach((a) => counts.set(a.type, (counts.get(a.type) || 0) + 1));
  return [...counts].sort((x, y) => y[1] - x[1] || String(x[0]).localeCompare(String(y[0]))).map(([type, count]) => ({ type, count, label: humanize(type) }));
}
export const filterActs = (acts, type) => (type && type !== "all" ? (acts || []).filter((a) => a.type === type) : acts || []);

/** Workouts, time and distance for a list of activities from `since` (a date) on. */
export function totalsSince(acts, since) {
  const list = (acts || []).filter((a) => actDate(a) >= since);
  return { workouts: list.length, seconds: list.reduce((t, a) => t + actTime(a), 0), distance: list.reduce((t, a) => t + (a.distance > 0 ? a.distance : 0), 0) };
}
export function periodTotals(acts) {
  const today = localToday();
  return { week: totalsSince(acts, mondayOf(today)), month: totalsSince(acts, addDays(today, -27)) };
}
export function totalsText(t) {
  return t.workouts ? [dur(t.seconds), t.distance > 0 ? distText(t.distance) : ""].filter(Boolean).join(", ") : "No workouts yet";
}

/**
 * Hours per week for the chart, oldest first, the last `n` weeks up to this one.
 * From summary.activities.weeks (by sport through by_type), else worked out from the raw activities.
 */
export function weeklyHours(sum, acts, type, n = 12) {
  const all = !type || type === "all";
  const weeks = sum?.activities?.weeks;
  const out = [];
  if (Array.isArray(weeks) && weeks.length) {
    weeks.slice(-n).forEach((w) => out.push({ date: w.week_start, hours: ((all ? w.seconds : w.by_type?.[type]?.seconds) || 0) / 3600 }));
    return out;
  }
  const last = mondayOf(localToday());
  const list = filterActs(acts, type);
  for (let k = n - 1; k >= 0; k--) {
    const s = addDays(last, -7 * k), e = addDays(s, 7);
    out.push({ date: s, hours: list.filter((a) => actDate(a) >= s && actDate(a) < e).reduce((t, a) => t + actTime(a), 0) / 3600 });
  }
  return out;
}

/** Garmin training load per week, same sources as weeklyHours (all sports). */
export function weeklyLoad(sum, acts, n = 16) {
  const weeks = sum?.activities?.weeks;
  if (Array.isArray(weeks) && weeks.length) return weeks.slice(-n).map((w) => ({ date: w.week_start, load: w.load || 0 }));
  const last = mondayOf(localToday()), out = [];
  for (let k = n - 1; k >= 0; k--) {
    const s = addDays(last, -7 * k), e = addDays(s, 7);
    out.push({ date: s, load: (acts || []).filter((a) => actDate(a) >= s && actDate(a) < e).reduce((t, a) => t + (a.activityTrainingLoad || 0), 0) });
  }
  return out;
}

const SPORTS = [["--act-run", "Run"], ["--act-bike", "Bike"], ["--act-strength", "Lift"], ["--act-climb", "Climb"], ["--act-walk", "Walk"], ["--act-swim", "Swim"], ["--act-other", "Other"]];
/** Load per week split by sport for the stacked bars: { weeks: [{ date, load, parts: [{ color, label, load }] }], sports in use, max }, or null without load. */
export function loadBySport(sum, acts, n = 8) {
  const weeks = weeklyLoad(sum, acts, n).map((w) => {
    const types = sum?.activities?.weeks?.find((x) => x.week_start === w.date)?.by_type;
    const list = types ? Object.entries(types).map(([type, x]) => [type, x.load || 0])
      : (acts || []).filter((a) => mondayOf(actDate(a)) === w.date).map((a) => [a.type, a.activityTrainingLoad || 0]);
    const by = {};
    list.forEach(([type, load]) => { const c = actColorVar(type) || "--act-other"; by[c] = (by[c] || 0) + load; });
    return { ...w, parts: SPORTS.filter(([c]) => by[c] > 0).map(([color, label]) => ({ color, label, load: by[color] })) };
  });
  const max = Math.max(...weeks.map((w) => w.load));
  return max > 0 ? { weeks, max, sports: SPORTS.filter(([c]) => weeks.some((w) => w.parts.some((p) => p.color === c))) } : null;
}

/* ---------- the detail sheet ---------- */
const KNOWN = new Set(["activityId", "activityName", "type", "startTimeLocal", "startTimeGMT", "endTimeGMT", "beginTimestamp", "sportTypeId", "eventType",
  "exerciseSets", "manufacturer", "isFavorite", "favorite", "hasImages", "hasVideo", "isParent", "parent", "isAutoCalcCalories", "autoCalcCalories",
  "isElevationCorrected", "elevationCorrected", "isDecoDive", "decoDive", "qualifyingDive", "isManualActivity", "manualActivity", "isPR", "pr", "deviceId", "unitOfPoolLength"]);

const ZONE_FLOORS = ["zone1Floor", "zone2Floor", "zone3Floor", "zone4Floor", "zone5Floor", "maxHeartRateUsed"];
/** Time in each zone: [{ zone, seconds, share, time, percent, range }]; null without data. `zones` = DATA.hrZones (bpm ranges, optional). */
export function zoneRows(a, prefix, zones) {
  const vals = [1, 2, 3, 4, 5].map((z) => a[`${prefix}${z}`] || 0);
  const total = vals.reduce((x, y) => x + y, 0);
  if (!(total > 0)) return null;
  const z = prefix === "hrTimeInZone_" && Array.isArray(zones) ? (zones.find((x) => /run/i.test(a.type || "") && x.sport === "RUNNING") || zones.find((x) => x.sport === "DEFAULT") || zones[0]) : null;
  return vals.map((v, i) => {
    const lo = z?.[ZONE_FLOORS[i]], hi = z?.[ZONE_FLOORS[i + 1]];
    return { zone: i + 1, seconds: v, share: v / total, time: dur(v, "clock"), percent: `${num((v / total) * 100)}%`, range: isNum(lo) && isNum(hi) ? `${num(lo)} to ${num(i < 4 ? hi - 1 : hi)} bpm` : "" };
  });
}

const rowsOf = (list) => list.filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== "–");
const fieldName = (k) => humanize(k.replace(/([a-z])([A-Z])/g, "$1_$2"));
const SPLIT_NAMES = { 1000: "1 km", 1609: "1 mile", 5000: "5 km", 10000: "10 km", 21098: "Half marathon", 42195: "Marathon" };
const message = (m) => (m ? humanize(m).toLowerCase() : "");

/** Everything the detail sheet shows, as plain data. `data` is the loaded dataset (hevy, hrZones). */
export function sheetModel(a, stats, data) {
  const used = new Set(KNOWN);
  const u = (...keys) => keys.forEach((k) => used.add(k));
  const st = statsOf(a, stats);
  const swim = isSwim(a), ride = isRide(a), run = /run|walk|hik/.test(a.type || "");
  const sections = [];
  const add = (title, rows, extra = {}) => { const r = rowsOf(rows); if (r.length || extra.zones || extra.note) sections.push({ title, rows: r, ...extra }); };

  u("averageHR", "maxHR", "minHR");
  for (let z = 1; z <= 5; z++) u(`hrTimeInZone_${z}`, `powerTimeInZone_${z}`);
  const hrZones = zoneRows(a, "hrTimeInZone_", data?.hrZones);
  const powerZones = zoneRows(a, "powerTimeInZone_");
  const strength = strengthModel(a, st, data, u);

  u("aerobicTrainingEffect", "anaerobicTrainingEffect", "aerobicTrainingEffectMessage", "anaerobicTrainingEffectMessage", "trainingEffectLabel", "activityTrainingLoad");
  u("duration", "movingDuration", "elapsedDuration", "distance", "averageSpeed", "maxSpeed", "avgGradeAdjustedSpeed", "steps", "lapCount", "locationName");
  u("averageRunningCadenceInStepsPerMinute", "maxRunningCadenceInStepsPerMinute", "maxDoubleCadence", "avgStrideLength", "avgGroundContactTime", "avgVerticalOscillation", "avgVerticalRatio", "avgPower", "maxPower", "normPower");
  u("poolLength", "activeLengths", "strokes", "avgStrokes", "averageSwolf", "averageSwimCadenceInStrokesPerMinute", "avgStrokeDistance");
  u("elevationGain", "elevationLoss", "minElevation", "maxElevation", "avgElevation", "maxVerticalSpeed", "minTemperature", "maxTemperature", "totalSets", "activeSets", "totalReps");
  const splitKeys = Object.keys(a).filter((k) => k.startsWith("fastestSplit_"));
  u(...splitKeys);

  if (a.averageHR || a.maxHR) add("Heart rate", [["Average", a.averageHR ? `${num(a.averageHR)} bpm` : null], ["Highest", a.maxHR ? `${num(a.maxHR)} bpm` : null]], { zones: hrZones, zoneTitle: "Time in each heart rate zone" });
  add("Training effect", [
    ["Main benefit", a.trainingEffectLabel ? humanize(a.trainingEffectLabel) : null],
    ["Aerobic", nz(a.aerobicTrainingEffect) ? [num(a.aerobicTrainingEffect, 1), message(a.aerobicTrainingEffectMessage)].filter(Boolean).join(", ") : null],
    ["Anaerobic", nz(a.anaerobicTrainingEffect) ? [num(a.anaerobicTrainingEffect, 1), message(a.anaerobicTrainingEffectMessage)].filter(Boolean).join(", ") : null],
    ["Training load", nz(a.activityTrainingLoad) ? num(a.activityTrainingLoad) : null],
  ]);
  const showTime = (s, ref) => (isNum(s) && Math.abs(s - ref) > 5 ? dur(s, "clock") : null);
  add("Overview", [
    ["Distance", a.distance > 0 ? distText(a.distance) : null],
    ...(swim ? [["Total time", dur(actTime(a), "clock")], ["Swim time", a.movingDuration ? dur(a.movingDuration, "clock") : null], ["Rest time", a.movingDuration ? dur(Math.max(0, actTime(a) - a.movingDuration), "clock") : null]]
      : [["Time", dur(a.duration, "clock")], ["Moving time", showTime(a.movingDuration, a.duration)], ["Elapsed time", showTime(a.elapsedDuration, a.duration)]]),
    [ride ? "Average speed" : swim ? "Average pace while swimming" : "Average pace", paceOrSpeed(a, st, swim, ride)],
    [ride ? "Highest speed" : "Best pace", a.maxSpeed > 0 && a.distance > 0 && !swim ? (ride ? `${num(a.maxSpeed * (metric() ? 3.6 : 2.23694), 1)} ${metric() ? "km/h" : "mph"}` : `${dur((metric() ? 1000 : 1609.344) / a.maxSpeed, "clock")} ${metric() ? "/km" : "/mi"}`) : null],
    ["Grade adjusted pace", a.avgGradeAdjustedSpeed > 0 && run ? `${dur((metric() ? 1000 : 1609.344) / a.avgGradeAdjustedSpeed, "clock")} ${metric() ? "/km" : "/mi"}` : null],
    ["Steps", a.steps ? num(a.steps) : null],
    ["Laps", a.lapCount ? num(a.lapCount) : null],
  ]);
  add("Running form and power", [
    ["Average cadence", a.averageRunningCadenceInStepsPerMinute ? `${num(a.averageRunningCadenceInStepsPerMinute)} steps/min` : null],
    ["Highest cadence", a.maxRunningCadenceInStepsPerMinute ? `${num(a.maxRunningCadenceInStepsPerMinute)} steps/min` : null],
    ["Stride length", a.avgStrideLength ? (metric() ? `${num(a.avgStrideLength / 100, 2)} m` : `${num(a.avgStrideLength / 30.48, 2)} ft`) : null],
    ["Ground contact time", a.avgGroundContactTime ? `${num(a.avgGroundContactTime)} ms` : null],
    ["Vertical oscillation", a.avgVerticalOscillation ? `${num(a.avgVerticalOscillation, 1)} cm` : null],
    ["Vertical ratio", a.avgVerticalRatio ? `${num(a.avgVerticalRatio, 1)}%` : null],
    ["Average power", a.avgPower ? `${num(a.avgPower)} W` : null],
    ["Highest power", a.maxPower ? `${num(a.maxPower)} W` : null],
    ["Normalized power", a.normPower ? `${num(a.normPower)} W` : null],
  ], { zones: powerZones, zoneTitle: "Time in each power zone" });
  if (swim) add("Swimming", [
    ["Pool length", a.poolLength ? `${num(a.poolLength / 100, 1)} m` : null],
    ["Lengths", a.activeLengths ? num(a.activeLengths) : null],
    ["Strokes", a.strokes ? num(a.strokes) : null],
    ["Strokes per length", a.avgStrokes ? num(a.avgStrokes, 1) : null],
    ["SWOLF", a.averageSwolf ? num(a.averageSwolf) : null],
    ["Stroke rate", a.averageSwimCadenceInStrokesPerMinute ? `${num(a.averageSwimCadenceInStrokesPerMinute)} strokes/min` : null],
    ["Distance per stroke", a.avgStrokeDistance ? `${num(a.avgStrokeDistance, 2)} m` : null],
  ]);
  add("Elevation and temperature", [
    ["Climbed", a.elevationGain ? elev(a.elevationGain) : null],
    ["Descended", a.elevationLoss ? elev(a.elevationLoss) : null],
    ["Lowest and highest point", nz(a.minElevation) && nz(a.maxElevation) ? `${elev(a.minElevation)} to ${elev(a.maxElevation)}` : null],
    ["Temperature", nz(a.minTemperature) && nz(a.maxTemperature) ? `${temp(a.minTemperature)} to ${temp(a.maxTemperature)}` : null],
  ]);
  add("Fastest splits", splitKeys.map((k) => +k.split("_")[1]).sort((x, y) => x - y).map((m) => [SPLIT_NAMES[m] || `${m} m`, dur(a[`fastestSplit_${m}`], "clock")]));

  const rest = Object.keys(a).filter((k) => !used.has(k) && (typeof a[k] === "number" || typeof a[k] === "string"));
  const where = [fmtDay(actDate(a), { weekday: "long", day: "numeric", month: "long", year: "numeric" }), clockStr(a.startTimeLocal), a.locationName].filter(Boolean).join(", ");
  return {
    title: a.activityName || humanize(a.type), type: a.type, where, key: keyStats(a, stats), strength, sections,
    other: rest.map((k) => [fieldName(k), typeof a[k] === "number" ? num(a[k], Number.isInteger(a[k]) ? 0 : 2) : String(a[k])]),
  };
}

function paceOrSpeed(a, st, swim, ride) {
  if (swim) { const p = swimPer100(st.swim_pace_100m_s); return p > 0 ? `${dur(p, "clock")} ${swimUnit()}` : null; }
  if (ride) return st.speed_kmh > 0 ? `${num(metric() ? st.speed_kmh : st.speed_kmh / 1.609344, 1)} ${metric() ? "km/h" : "mph"}` : null;
  return st.pace_s_per_km > 0 ? `${dur(metric() ? st.pace_s_per_km : st.pace_s_per_km * 1.609344, "clock")} ${metric() ? "/km" : "/mi"}` : null;
}

const liftText = (kg) => (!nz(kg) ? "–" : metric() ? `${num(kg, kg % 1 ? 1 : 0)} kg` : `${num(kg * 2.20462, 0)} lb`);

/** Strength: the Hevy exercises linked to this session (set by set), else Garmin's coarse per-category summary. null for other sports. */
export function strengthModel(a, st, data, u = () => {}) {
  u("totalSets", "activeSets", "totalReps");
  const id = st.hevy?.workout_id;
  const w = id && data?.hevy?.workouts?.find((x) => x.id === id);
  if (w) {
    const exercises = (w.exercises || []).map((ex) => ({
      name: data.hevy.templates?.[ex.templateId]?.title || ex.title || "Exercise",
      sets: (ex.sets || []).map((x) => ({ text: `${x.kg > 0 ? `${liftText(x.kg)} × ` : ""}${num(x.reps)}`, warmup: x.type === "warmup" })),
    }));
    return { source: "hevy", title: "Exercises, from Hevy", exercises, rows: rowsOf([["Gym load", nz(st.hevy.gym_load) ? num(st.hevy.gym_load) : null], ["Hard sets", num(st.hevy.hard_sets)], ["Volume", nz(st.hevy.volume_kg) ? weight(st.hevy.volume_kg) : null]]) };
  }
  const cats = (a.exerciseSets || []).filter((x) => x.sets);
  if (!a.totalSets && !cats.length) return null;
  return {
    source: "garmin", title: "Exercises", rows: rowsOf([["Sets", a.totalSets ? num(a.activeSets ?? a.totalSets) : null], ["Reps", a.totalReps ? num(a.totalReps) : null]]),
    exercises: cats.map((x) => ({ name: humanize(x.category), sets: [{ text: `${plural(x.sets, "set")}, ${plural(x.reps, "rep")}`, warmup: false }] })),
  };
}
