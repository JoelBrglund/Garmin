// Calculations behind the dashboard's estimates: VO2 max, load focus, aerobic training status and readiness.
// No DOM and no storage. The data comes from state.js, the thresholds from config.js (tune them there).

import { RD, TS, VO } from "./config.js";
import { loadEvents } from "./hevy.js";
import { DATA } from "./state.js";
import {
  actDate,
  avg,
  dayDate,
  dist,
  fmtDay,
  isRealRun,
  isStrength,
  isSwim,
  judge,
  latestDate,
  median,
  num,
  nz,
  pace,
  paceUnit
} from "./util.js";

// One value per eligible run / swim, oldest first.
function vo2Points(kind) {
  const rhr = new Map(DATA.days.map((d) => [d.date, d.rhr]));
  const zone = (DATA.hrZones || []).find((z) => z.sport === "RUNNING") || (DATA.hrZones || [])[0] || {};
  const runMax = zone.maxHeartRateUsed || 194, zoneRest = zone.restingHeartRateUsed || 48;
  const out = [];
  const poolOf = (a) => (a.poolLength > 0 ? Math.round(a.poolLength / 100) : 0);
  const usualSwolf = new Map(); // your usual SWOLF per pool length
  if (kind === "swim") {
    const by = new Map();
    DATA.activities.filter((a) => isSwim(a) && a.averageSwolf > 0).forEach((a) => { const k = poolOf(a); if (!by.has(k)) by.set(k, []); by.get(k).push(a.averageSwolf); });
    by.forEach((v, k) => usualSwolf.set(k, median(v)));
  }
  DATA.activities.forEach((a) => {
    if (!a.averageHR) return;
    const rest = rhr.get(actDate(a)) ?? zoneRest;
    if (kind === "run" && isRealRun(a)) {
      const v = a.avgGradeAdjustedSpeed || a.averageSpeed, hrr = (a.averageHR - rest) / (runMax - rest);
      if (!(a.duration >= VO.runMinSec) || a.distance < VO.runMinDist || !(v >= VO.runMinSpeed) || hrr < VO.hrrLo || hrr > VO.hrrHi) return;
      out.push({ date: actDate(a), value: (12 * v) / hrr + 3.5 + VO.runOffset, long: a.duration > VO.longRunMin * 60, pool: 0,
        tip: `${fmtDay(actDate(a))}, ${dist(a.distance, 1)}, ${pace(a.averageSpeed)} ${paceUnit()}, ${num(a.averageHR)} bpm` });
    } else if (kind === "swim" && isSwim(a)) {
      const secs = a.movingDuration || a.duration, hrr = (a.averageHR - rest) / (VO.swimHrMax - rest);
      if (!(secs > 0) || a.distance < VO.swimMinDist || hrr < VO.swimHrrLo || hrr > VO.swimHrrHi) return;
      const pool = poolOf(a);
      if (a.averageSwolf > 0 && usualSwolf.get(pool) && a.averageSwolf > usualSwolf.get(pool) * VO.swimTechSwolf) return; // drill / technique session
      out.push({ date: actDate(a), value: (VO.swimScale * (a.distance / secs)) / hrr, long: false, pool,
        tip: `${fmtDay(actDate(a))}, ${dist(a.distance)}, ${pool ? pool + " m pool" : "open water"}` });
    }
  });
  return out.sort((x, y) => x.date.localeCompare(y.date));
}

// Current value (median of the last 6 weeks) and trend (last 4 weeks vs the 4 before).
export function vo2Summary(kind, day = latestDate()) {
  const age = (p) => (dayDate(day) - dayDate(p.date)) / 86400000;
  const all = vo2Points(kind).filter((p) => age(p) >= 0);
  let pts = all, pool = null;
  if (kind === "swim" && all.length) { pool = all[all.length - 1].pool; pts = all.filter((p) => p.pool === pool); } // like with like
  const pick = (lo, hi) => { const w = pts.filter((p) => age(p) >= lo && age(p) < hi), steady = w.filter((p) => !p.long); return steady.length >= VO.minN ? steady : w; };
  const res = { kind, all, pts, pool, value: null, date: null, stale: false, trend: null };
  const cur = pick(0, VO.currentDays);
  if (cur.length >= VO.minN) { res.value = median(cur.map((p) => p.value)); res.date = cur[cur.length - 1].date; }
  else if (pts.length) { res.value = pts[pts.length - 1].value; res.date = pts[pts.length - 1].date; res.stale = true; }
  const c = pick(0, 28), pr = pick(28, 56);
  if (c.length >= VO.minN && pr.length >= VO.minN) {
    const now = median(c.map((p) => p.value)), before = median(pr.map((p) => p.value));
    res.trend = { now, before, diff: now - before, verdict: judge(now, before, VO.tol) };
  }
  return res;
}

// Running efficiency: metres covered per heartbeat (average speed x 60 / average heart rate). A higher number at the same effort means a fitter engine.
// One value per run that is long enough, oldest first. Value = median of the last 6 weeks, trend = last 4 weeks against the 4 before (like VO2 max).
export function runEfficiency(day = latestDate()) {
  const age = (p) => (dayDate(day) - dayDate(p.date)) / 86400000;
  const all = DATA.activities.filter((a) => isRealRun(a) && a.averageHR > 0 && a.averageSpeed > 0 && a.duration >= VO.runMinSec && a.distance >= VO.runMinDist)
    .map((a) => ({ date: actDate(a), value: (a.averageSpeed * 60) / a.averageHR,
      tip: `${fmtDay(actDate(a))}, ${dist(a.distance, 1)}, ${pace(a.averageSpeed)} ${paceUnit()}, ${num(a.averageHR)} bpm` }))
    .sort((x, y) => x.date.localeCompare(y.date)).filter((p) => age(p) >= 0);
  const pick = (lo, hi) => all.filter((p) => age(p) >= lo && age(p) < hi).map((p) => p.value);
  const res = { all, value: null, date: null, stale: false, trend: null };
  const cur = pick(0, VO.currentDays);
  if (cur.length >= VO.minN) { res.value = median(cur); res.date = all[all.length - 1].date; }
  else if (all.length) { res.value = all[all.length - 1].value; res.date = all[all.length - 1].date; res.stale = true; }
  const c = pick(0, 28), pr = pick(28, 56);
  if (c.length >= VO.minN && pr.length >= VO.minN) {
    const now = median(c), before = median(pr);
    res.trend = { now, before, diff: now - before, verdict: judge(now, before, VO.tol) };
  }
  return res;
}

// Splits 28 days of training load into low aerobic, high aerobic and anaerobic.
function loadFocus(day) {
  const out = { low: 0, high: 0, an: 0 };
  DATA.activities.forEach((a) => {
    const age = (dayDate(day) - dayDate(actDate(a))) / 86400000;
    const L = a.activityTrainingLoad;
    if (isStrength(a) || age < 0 || age >= 28 || !nz(L)) return;
    const ae = a.aerobicTrainingEffect || 0, an = a.anaerobicTrainingEffect || 0;
    const anShare = an >= TS.anaerobicMinTE && ae + an > 0 ? (TS.anaerobicWeight * an) / (ae + an) : 0;
    const z = [1, 2, 3, 4, 5].map((i) => a[`hrTimeInZone_${i}`] || 0), zt = z.reduce((x, y) => x + y, 0);
    const lowShare = zt ? (z[0] + z[1]) / zt : 0.5;
    out.an += L * anShare;
    out.low += L * (1 - anShare) * lowShare;
    out.high += L * (1 - anShare) * (1 - lowShare);
  });
  return { ...out, total: out.low + out.high + out.an };
}

// Days from `d` to `day` (positive = d is in the past).
const daysBefore = (day, d) => (dayDate(day) - dayDate(d)) / 86400000;
// The items whose date lies between lo (inclusive) and hi (exclusive) days before `day`.
const inWindow = (day, list, get, lo, hi) => list.filter((x) => { const g = daysBefore(day, get(x)); return g >= lo && g < hi; });

// Load numbers for the status: this week's cardio load against the 4-week weekly average (Garmin's own acute / chronic load add up lifting too).
function loadSummary(day) {
  // Aerobic status looks at cardio only (swim, run, walk, bike); lifting has its own gauges.
  const acts = DATA.activities.filter((a) => daysBefore(day, actDate(a)) >= 0 && !isStrength(a));
  const loadSum = (lo, hi) => inWindow(day, acts, actDate, lo, hi).reduce((s, a) => s + (a.activityTrainingLoad || 0), 0);
  const days = DATA.days.filter((d) => daysBefore(day, d.date) >= 0);
  const load7 = loadSum(0, 7), chronic = loadSum(0, 28) / 4;
  const ratio = chronic > 0 ? load7 / chronic : null;
  const prevRatio = chronic > 0 ? loadSum(7, 14) / chronic : null;
  const workouts = inWindow(day, acts, actDate, 0, 28).length;
  const allLoad = (lo, hi) => DATA.activities.filter((a) => { const g = daysBefore(day, actDate(a)); return g >= lo && g < hi; }).reduce((s, a) => s + (a.activityTrainingLoad || 0), 0);
  return { acts, days, load7, chronic, ratio, prevRatio, workouts, totalLoad7: allLoad(0, 7), totalChronic: allLoad(0, 28) / 4 };
}

// Fitness signals (swimming leads): each compares the last weeks with the weeks before and votes up / flat / down.
// Pushes them onto res.signals and returns the recovery numbers the status rules also need.
function addFitnessSignals(res, day, { acts, days }) {
  const swims = acts.filter((a) => isSwim(a) && a.distance >= TS.swimMinDist && a.averageHR && (a.movingDuration || a.duration));
  const swimWin = (val) => {
    const cur = inWindow(day, swims, actDate, 0, 28).map(val), prev = inWindow(day, swims, actDate, 28, 56).map(val);
    return cur.filter(nz).length >= TS.swimMinN && prev.filter(nz).length >= TS.swimMinN ? [median(cur), median(prev)] : null;
  };
  const add = (key, label, weight, verdict, detail) => res.signals.push({ key, label, weight, verdict, detail });

  const sv = vo2Summary("swim", day);
  if (sv.trend) add("swimVo2", "Swim VO2 max", 2, sv.trend.verdict,
    `${num(sv.trend.now, 1)} now vs ${num(sv.trend.before, 1)} before${sv.pool ? ` (${sv.pool} m pool)` : ""}`);
  // SWOLF depends on pool length (50 m pools read about double 25 m pools), so scale it to a 25 m pool.
  const sw = swimWin((a) => a.averageSwolf > 0 && a.poolLength > 0 ? a.averageSwolf / (a.poolLength / 100 / 25) : null);
  if (sw) add("swolf", "SWOLF (per 25 m)", 1, judge(sw[0], sw[1], TS.swimTol, { lowerIsBetter: true }),
    `${num(sw[0], 1)} now vs ${num(sw[1], 1)} before (lower is better)`);

  const rhrAvg = (lo, hi) => avg(inWindow(day, days, (d) => d.date, lo, hi).map((d) => d.rhr));
  const rhrNow = rhrAvg(0, 14), rhrPrev = rhrAvg(14, 56);
  const rhrCount = inWindow(day, days, (d) => d.date, 0, 14).filter((d) => nz(d.rhr)).length;
  if (nz(rhrNow) && nz(rhrPrev) && rhrCount >= 7) add("rhr", "Resting heart rate", 1,
    judge(rhrNow, rhrPrev, TS.rhrTol, { relative: false, lowerIsBetter: true }), `${num(rhrNow, 1)} bpm now vs ${num(rhrPrev, 1)} before`);

  const hrvAvg = (lo, hi) => avg(inWindow(day, days, (d) => d.date, lo, hi).map((d) => d.hrv?.avg));
  const hrvNow = hrvAvg(0, 7), hrvPrev = hrvAvg(7, 49);
  const latestHrv = [...days].reverse().find((d) => d.hrv)?.hrv;
  const hrvLow = !!latestHrv && (/^(LOW|POOR)/.test(latestHrv.status || "")
    || (nz(latestHrv.weekly) && nz(latestHrv.low) && latestHrv.weekly < latestHrv.low));
  if (nz(hrvNow) && nz(hrvPrev)) {
    const v = hrvLow ? "down" : judge(hrvNow, hrvPrev, TS.hrvTol);
    add("hrv", "HRV", 1, v, `${num(hrvNow)} ms (7-day) vs ${num(hrvPrev)} before${hrvLow ? ", below your normal range" : ""}`);
  }

  const rv = vo2Summary("run", day);
  if (rv.trend) add("runVo2", "Running VO2 max", 1, rv.trend.verdict, `${num(rv.trend.now, 1)} now vs ${num(rv.trend.before, 1)} before`);
  return { rhrNow, rhrPrev, hrvLow };
}

// Weighted vote: improving +weight, declining -weight. Needs at least two signals.
function fitnessTrend(signals) {
  if (signals.length < 2) return null;
  const W = signals.reduce((s, x) => s + x.weight, 0);
  const score = signals.reduce((s, x) => s + x.weight * (x.verdict === "up" ? 1 : x.verdict === "down" ? -1 : 0), 0) / W;
  return score > TS.trendCut ? "up" : score < -TS.trendCut ? "down" : "flat";
}

// The status (first matching rule wins): no status, overreaching, detraining, recovery, unproductive, peaking, productive, maintaining.
function classifyStatus(res, { days, workouts, ratio, prevRatio, rhrNow, rhrPrev, hrvLow }) {
  const set = (key, label, tone, reason) => Object.assign(res, { key, label, tone, reason });
  const trendText = { up: "your fitness signals are improving", down: "your fitness signals are slipping", flat: "your fitness signals are steady" }[res.trend] || "";
  const rhrRose = nz(rhrNow) && nz(rhrPrev) && rhrNow - rhrPrev >= TS.rhrRise;
  const enough = days.length >= TS.minDays && workouts >= TS.minWorkouts && ratio !== null;

  if (!enough) set("none", "No status", "", `Needs at least ${TS.minDays} days of data and ${TS.minWorkouts} workouts in the last 4 weeks.`);
  else if (ratio > TS.over || (ratio > TS.overStressed && (hrvLow || rhrRose)))
    set("overreaching", "Overreaching", "critical", `This week's load is ${num(ratio, 2)}× your 4-week average${hrvLow || rhrRose ? ", and your recovery markers are strained" : ""}. Ease off for a few days.`);
  else if (ratio < TS.detrain || (ratio < TS.recovery && prevRatio !== null && prevRatio < TS.recovery))
    set("detraining", "Detraining", "warning", `Load has been well below your usual for a while (${num(ratio, 2)}× your 4-week average). Fitness starts to fade.`);
  else if (ratio < TS.recovery)
    set("recovery", "Recovery", "", `A lighter week (${num(ratio, 2)}× your 4-week average). Your body can absorb the recent training.`);
  else if (res.trend === null)
    set("none", "No status", "", "Not enough fitness data (swims, resting HR, HRV) to judge your trend yet.");
  else if (res.trend === "down")
    set("unproductive", "Unproductive", "warning", `Load is normal (${num(ratio, 2)}×) but ${trendText}. Check your sleep and recovery.`);
  else if (res.trend === "up" && ratio <= TS.peakMax && !hrvLow)
    set("peaking", "Peaking", "good", `Load is easy to moderate (${num(ratio, 2)}×) and ${trendText}. A good time for a hard effort.`);
  else if (res.trend === "up" && ratio >= TS.productiveMin)
    set("productive", "Productive", "good", `Load is solid (${num(ratio, 2)}×) and ${trendText}. Keep the current plan.`);
  else set("maintaining", "Maintaining", "", `Load is in your normal range (${num(ratio, 2)}×) and ${trendText}.`);
}

export function trainingStatus(day = latestDate()) {
  const L = loadSummary(day);
  const res = { day, load7: L.load7, chronic: L.chronic, ratio: L.ratio, workouts: L.workouts, signals: [], trend: null, focus: loadFocus(day), totalLoad7: L.totalLoad7, totalChronic: L.totalChronic };
  const recovery = addFitnessSignals(res, day, L);
  res.trend = fitnessTrend(res.signals);
  classifyStatus(res, { ...L, ...recovery });
  return res;
}

/* ---------- Readiness (0-100) ----------
   How ready you are to train hard today: recovery markers (HRV, sleep, resting HR) plus how much
   recent training (cardio and lifting) is still weighing on you. Garmin's own Training Readiness
   isn't in the API, so this is an estimate. Weights and cut-offs are in RD. */

const clamp100 = (x) => Math.max(0, Math.min(100, x));
const sdOf = (vals) => { const v = vals.filter(nz); if (v.length < 4) return null; const m = avg(v); return Math.sqrt(avg(v.map((x) => (x - m) ** 2))); };

export function readiness(day = latestDate()) {
  const days = DATA.days.filter((d) => d.date <= day).reverse(); // newest first
  const cur = days[0];
  const parts = [];
  const add = (key, label, score, detail, value) => parts.push({ key, label, score: Math.round(clamp100(score)), detail, value }); // value: the plain reading shown on Today
  const prior = (pick) => days.slice(1, 1 + RD.baselineDays).map(pick);

  const hrvs = days.slice(0, RD.nights).map((d) => d.hrv?.avg).filter(nz);
  const hrvBase = prior((d) => d.hrv?.avg).filter(nz);
  if (hrvs.length >= 2 && hrvBase.length >= 14) {
    const b = avg(hrvBase), sd = Math.max(sdOf(hrvBase) || 0, b * 0.05), now = avg(hrvs);
    add("hrv", "HRV", 70 + ((now - b) / sd) * 20, `${num(now)} ms (3-night avg) vs ${num(b)} usual`, { n: num(now), unit: "ms" });
  }
  const sl = days.slice(0, RD.nights).map((d) => d.sleep?.score).filter(nz);
  if (sl.length >= 2) add("sleep", "Sleep", avg(sl), `Sleep score ${num(avg(sl))} over the last ${sl.length} nights`, { n: num(avg(sl)), unit: "" });
  const rhrBase = prior((d) => d.rhr).filter(nz);
  if (nz(cur?.rhr) && rhrBase.length >= 14) {
    const b = avg(rhrBase), sd = Math.max(sdOf(rhrBase) || 0, 1);
    add("rhr", "Resting heart rate", 75 - ((cur.rhr - b) / sd) * 20, `${num(cur.rhr)} bpm vs ${num(b, 1)} usual`, { n: num(cur.rhr), unit: "bpm" });
  }
  // Fatigue: workout loads fade with a half-life, compared with what your normal days look like.
  const ageOf = (e) => (dayDate(day) - dayDate(e.date)) / 86400000;
  const acts = loadEvents().filter((e) => ageOf(e) >= 0);
  const k = Math.LN2 / RD.halfLifeDays;
  const decayed = acts.filter((e) => ageOf(e) < 10).reduce((s, e) => s + e.load * Math.exp(-k * ageOf(e)), 0);
  const daily = acts.filter((e) => ageOf(e) < 28).reduce((s, e) => s + e.load, 0) / 28;
  if (daily > 0 && days.length >= 14) {
    const fr = decayed / (daily * RD.steadyLoad);
    add("load", "Recent training", 100 - (fr - 0.4) * 60, fr > 1.2 ? "Heavier than usual in the last few days" : fr < 0.7 ? "Lighter than usual in the last few days" : "About your usual recent load", { n: num(fr, 2), unit: "×" });
  }

  const res = { day, parts, score: null, label: "No readiness", tone: "", reason: "Not enough recovery data yet." };
  if (parts.length < RD.minParts) return res;
  const wsum = parts.reduce((s, p) => s + RD.weights[p.key], 0);
  res.score = Math.round(parts.reduce((s, p) => s + p.score * RD.weights[p.key], 0) / wsum);
  const [, label, tone] = RD.labels.find(([min]) => res.score >= min);
  Object.assign(res, { label, tone });
  const worst = [...parts].sort((a, b) => a.score - b.score)[0];
  const why = { hrv: "HRV is below your usual", sleep: "sleep has been short or poor", rhr: "resting heart rate is up", load: "recent training is still weighing on you" };
  res.reason = worst.score >= 70 ? "Recovery markers and recent load all look good." : `Held back mostly because ${why[worst.key]}.`;
  return res;
}
