// Strength (Hevy) calculations: sets, estimated 1RM, linking Hevy workouts to Garmin sessions, gym load and
// gym status. No DOM and no storage. Hidden entirely by the views when data.hevy is absent.

import { GROUPS, GS, HV, MUSCLE_GROUP, TS } from "./config.js";
import { DATA } from "./state.js";
import { actDate, addDays, avg, dayDate, isStrength, isSwim, judge, latestDate, metric, num, nz } from "./util.js";

/* ---------- Strength (Hevy) ----------
   Garmin records lifting as "1 set, 0 reps", so exercises, sets and weights come from Hevy
   (data.hevy, added by fetch/fetch_hevy.py). Everything here is hidden when there is no Hevy data.
   Gym load is an estimate: hard sets x HV.loadPerSet (Garmin under-counts lifting). */

// Training load counted toward fatigue. Lifting uses the Hevy-based gym load when available (Garmin under-counts it).
const effLoad = (a) => (a.hevy ? Math.max(a.activityTrainingLoad || 0, hevyLoad(a.hevy)) : a.activityTrainingLoad || 0);

const hevyMs = (iso) => Date.parse(iso);
export const hevyDate = (w) => new Intl.DateTimeFormat("en-CA", { timeZone: DATA.timezone }).format(new Date(hevyMs(w.start)));
const isHard = (s) => HV.hardTypes.includes(s.type || "normal") && (s.reps > 0 || s.kg > 0);
const hardSets = (ex) => (ex.sets || []).filter(isHard);
const setE1rm = (s) => (s.kg > 0 && s.reps > 0 && s.reps <= HV.e1rmMaxReps ? s.kg * (1 + s.reps / 30) : null);
export const hevyStats = (w) => {
  let sets = 0, volume = 0, exercises = 0;
  w.exercises.forEach((ex) => { const h = hardSets(ex); if (h.length) exercises++; sets += h.length; volume += h.reduce((v, s) => v + (s.kg || 0) * (s.reps || 0), 0); });
  return { sets, volume, exercises };
};
export const hevyLoad = (w) => hevyStats(w).sets * HV.loadPerSet;
export const lift = (kg) => !nz(kg) ? "–" : metric() ? `${num(kg, kg % 1 ? 1 : 0)} kg` : `${num(kg * 2.20462, 0)} lb`;
export const volText = (kg) => metric() ? `${num(kg / 1000, 1)} t` : `${num(kg * 2.20462)} lb`;
export const exName = (ex) => DATA.hevy?.templates?.[ex.templateId]?.title || ex.title || "Exercise";

// Weighted hard sets per muscle (primary 1, secondary 0.5).
export function muscleSets(w) {
  const out = {};
  w.exercises.forEach((ex) => {
    const n = hardSets(ex).length, t = DATA.hevy.templates?.[ex.templateId];
    if (!n || !t) return;
    if (t.primary) out[t.primary] = (out[t.primary] || 0) + n;
    (t.secondary || []).forEach((m) => { out[m] = (out[m] || 0) + n * 0.5; });
  });
  return out;
}
export const groupSets = (w) => {
  const g = { push: 0, pull: 0, legs: 0, core: 0 };
  Object.entries(muscleSets(w)).forEach(([m, v]) => { if (MUSCLE_GROUP[m]) g[MUSCLE_GROUP[m]] += v; });
  return g;
};

// Pairs each Hevy workout with the Garmin strength session it overlaps (by time).
export function linkHevy() {
  DATA.activities.forEach((a) => { delete a.hevy; });
  if (!DATA.hevy) return;
  const used = new Set();
  DATA.hevy.workouts.forEach((w) => { w.matched = false; });
  DATA.activities.filter(isStrength).forEach((a) => {
    const s = a.beginTimestamp || Date.parse(`${String(a.startTimeGMT).replace(" ", "T")}Z`), e = s + (a.duration || 0) * 1000, slack = HV.matchSlackMin * 60000;
    let best = null, bestOv = 0;
    DATA.hevy.workouts.forEach((w) => {
      if (used.has(w.id)) return;
      const ov = Math.min(e + slack, hevyMs(w.end)) - Math.max(s - slack, hevyMs(w.start));
      if (ov > bestOv) { best = w; bestOv = ov; }
    });
    if (best) { used.add(best.id); a.hevy = best; best.matched = true; }
  });
}

// Everything that counts as lifting: Garmin strength sessions plus Hevy workouts the watch missed.
export function strengthEvents() {
  const ev = DATA.activities.filter(isStrength).map((a) => ({ date: actDate(a), load: effLoad(a), a, w: a.hevy || null }));
  (DATA.hevy?.workouts || []).filter((w) => !w.matched).forEach((w) => ev.push({ date: hevyDate(w), load: hevyLoad(w), a: null, w }));
  return ev.sort((x, y) => x.date.localeCompare(y.date));
}
// Everything that adds fatigue: cardio at Garmin's load, lifting at the fairer gym load.
export const loadEvents = () => DATA.activities.filter((a) => !isStrength(a)).map((a) => ({ date: actDate(a), load: effLoad(a) })).concat(strengthEvents().map((e) => ({ date: e.date, load: e.load })));

// Best estimated 1RM (and heaviest set) per lift per session, oldest first.
export function liftHistory() {
  const map = new Map();
  [...DATA.hevy.workouts].sort((a, b) => a.start.localeCompare(b.start)).forEach((w) => {
    w.exercises.forEach((ex) => {
      const key = ex.templateId || ex.title;
      let best = null, top = null;
      hardSets(ex).forEach((s) => {
        const e = setE1rm(s);
        if (e && (!best || e > best.e1rm)) best = { e1rm: e, kg: s.kg, reps: s.reps };
        if (s.kg > 0 && (!top || s.kg > top.kg)) top = { kg: s.kg, reps: s.reps };
      });
      if (!best) return;
      if (!map.has(key)) map.set(key, { key, name: exName(ex), points: [] });
      map.get(key).points.push({ date: hevyDate(w), e1rm: best.e1rm, kg: best.kg, reps: best.reps, top });
    });
  });
  return [...map.values()];
}

// Personal records: a session whose estimated 1RM beat everything before it.
export function recentPRs(n = 8) {
  const out = [];
  liftHistory().forEach((l) => {
    let max = 0;
    l.points.forEach((p, i) => { if (i > 0 && p.e1rm > max * 1.0001) out.push({ name: l.name, ...p }); max = Math.max(max, p.e1rm); });
  });
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, n);
}

// Muscle groups worked hard recently: "fresh" again after HV.freshDays.
export function freshness(day) {
  const last = {};
  (DATA.hevy?.workouts || []).forEach((w) => {
    const d = hevyDate(w);
    if (d > day) return;
    const g = groupSets(w);
    GROUPS.forEach(([k]) => { if (g[k] >= HV.freshHeavySets && (!last[k] || d > last[k])) last[k] = d; });
  });
  return GROUPS.map(([k, label]) => {
    const days = last[k] ? (dayDate(day) - dayDate(last[k])) / 86400000 : null;
    const fresh = days === null || days >= HV.freshDays;
    return { key: k, label, days, fresh, text: days === null ? "not trained recently" : days === 0 ? "worked hard today" : `worked hard ${num(days)} day${days === 1 ? "" : "s"} ago` };
  });
}

export function gymStatus(day = latestDate()) {
  const age = (d) => (dayDate(day) - dayDate(d)) / 86400000;
  const res = { day, signals: [], trend: null, ratio: null, load7: 0, chronic: 0, sessions: 0 };
  const set = (key, label, tone, reason) => Object.assign(res, { key, label, tone, reason });
  if (!DATA.hevy) { set("none", "Needs Hevy", "", "Garmin doesn't record exercises, sets or weights. Connect Hevy to track your lifting."); return res; }

  const ev = strengthEvents().filter((e) => age(e.date) >= 0);
  const inWin = (list, get, lo, hi) => list.filter((x) => { const g = age(get(x)); return g >= lo && g < hi; });
  const loadSum = (lo, hi) => inWin(ev, (e) => e.date, lo, hi).reduce((s, e) => s + e.load, 0);
  res.load7 = loadSum(0, 7); res.chronic = loadSum(0, 28) / 4;
  res.ratio = res.chronic > 0 ? res.load7 / res.chronic : null;
  const prevRatio = res.chronic > 0 ? loadSum(7, 14) / res.chronic : null;
  res.sessions = inWin(ev, (e) => e.date, 0, 28).length;
  const firstDate = DATA.hevy.workouts.map(hevyDate).sort()[0];
  const spanDays = firstDate ? age(firstDate) : 0;

  // Lifts: best estimated 1RM, last 28 days vs the 28 before.
  const hist = liftHistory().map((l) => ({ ...l, points: l.points.filter((p) => age(p.date) >= 0) }));
  const changes = [];
  hist.forEach((l) => {
    const cur = inWin(l.points, (p) => p.date, 0, 28), prev = inWin(l.points, (p) => p.date, 28, 56);
    if (cur.length >= HV.minSessions && prev.length >= HV.minSessions)
      changes.push({ name: l.name, cur: Math.max(...cur.map((p) => p.e1rm)), prev: Math.max(...prev.map((p) => p.e1rm)) });
  });
  res.lifts = changes;
  const add = (key, label, weight, verdict, detail) => res.signals.push({ key, label, weight, verdict, detail });
  if (changes.length >= HV.minLifts) {
    const up = changes.filter((c) => judge(c.cur, c.prev, HV.trendTol) === "up").length, down = changes.filter((c) => judge(c.cur, c.prev, HV.trendTol) === "down").length;
    const sc = (up - down) / changes.length;
    add("lifts", "Lift progress", 2, sc > GS.trendCut ? "up" : sc < -GS.trendCut ? "down" : "flat",
      `${up} of ${changes.length} main lifts up, ${down} down (best 1RM, last 4 weeks vs the 4 before)`);
  }
  const setsIn = (lo, hi) => inWin(ev, (e) => e.date, lo, hi).reduce((s, e) => s + (e.w ? hevyStats(e.w).sets : 0), 0);
  const s1 = setsIn(0, 28), s0 = setsIn(28, 56);
  if (s0 > 0) add("volume", "Weekly hard sets", 1, judge(s1, s0, HV.volumeTol), `${num(s1 / 4, 1)} per week now vs ${num(s0 / 4, 1)} before`);
  if (res.signals.length >= 2 || (res.signals.length === 1 && res.signals[0].key === "lifts")) {
    const W = res.signals.reduce((s, x) => s + x.weight, 0);
    const score = res.signals.reduce((s, x) => s + x.weight * (x.verdict === "up" ? 1 : x.verdict === "down" ? -1 : 0), 0) / W;
    res.trend = score > GS.trendCut ? "up" : score < -GS.trendCut ? "down" : "flat";
  }

  const r = res.ratio, liftsDown = res.signals.some((s) => s.key === "lifts" && s.verdict === "down");
  const trendText = { up: "your lifts are going up", down: "your lifts are slipping", flat: "your lifts are steady" }[res.trend] || "";
  if (spanDays < GS.minDays || res.sessions < GS.minSessions || r === null)
    set("none", "No status", "", `Needs at least ${GS.minDays} days of logged lifting and ${GS.minSessions} sessions in the last 4 weeks.`);
  else if (r > GS.over || (r > GS.overStressed && liftsDown))
    set("overreaching", "Overreaching", "critical", `This week's lifting load is ${num(r, 2)}× your 4-week average${liftsDown ? " and lifts are dropping" : ""}. Consider a lighter week.`);
  else if (r < GS.detrain || (r < GS.recovery && prevRatio !== null && prevRatio < GS.recovery))
    set("detraining", "Detraining", "warning", `Lifting has been well below your usual for a while (${num(r, 2)}× your 4-week average). Strength fades first.`);
  else if (r < GS.recovery)
    set("recovery", "Recovery", "", `A lighter lifting week (${num(r, 2)}× your 4-week average), good for absorbing the work.`);
  else if (res.trend === null)
    set("none", "No status", "", "Not enough repeated lifts yet to judge progress. Keep logging the same exercises.");
  else if (res.trend === "down")
    set("unproductive", "Unproductive", "warning", `Lifting load is normal (${num(r, 2)}×) but ${trendText}. Check sleep, food and recovery.`);
  else if (res.trend === "up" && r <= GS.peakMax)
    set("peaking", "Peaking", "good", `Lifting load is easy to moderate (${num(r, 2)}×) and ${trendText}. A good time to test strength.`);
  else if (res.trend === "up" && r >= GS.productiveMin)
    set("productive", "Productive", "good", `Lifting load is solid (${num(r, 2)}×) and ${trendText}. Keep going.`);
  else set("maintaining", "Maintaining", "", `Lifting load is in your normal range (${num(r, 2)}×) and ${trendText}.`);
  return res;
}

// Day-after comparisons: lifting vs not, and heavy legs vs not.
export function strengthSwimLink() {
  const ev = strengthEvents();
  const lifted = new Set(ev.map((e) => e.date));
  const heavyLegs = new Set(ev.filter((e) => e.w && groupSets(e.w).legs >= HV.freshHeavySets + 2).map((e) => e.date));
  const prevDay = (d) => addDays(d, -1);
  const sets = [];
  const split = (items, pick, inSet, label, fmt, lowerBetter) => {
    const a = items.filter((x) => inSet.has(prevDay(x.date))).map(pick).filter(nz), b = items.filter((x) => !inSet.has(prevDay(x.date))).map(pick).filter(nz);
    sets.push({ label, a, b, fmt, lowerBetter });
  };
  const hrvDays = DATA.days.filter((d) => d.hrv && nz(d.hrv.avg)), rhrDays = DATA.days.filter((d) => nz(d.rhr));
  const swims = DATA.activities.filter((a) => isSwim(a) && a.distance >= TS.swimMinDist && a.averageHR && (a.movingDuration || a.duration))
    .map((a) => ({ date: actDate(a), e: a.distance / ((a.movingDuration || a.duration) / 60) / a.averageHR }));
  const [hl, ll] = [["after lifting", "after other days", lifted], ["after heavy leg days", "after other days", heavyLegs]];
  [hl, ll].forEach(([an, bn, inSet]) => {
    split(hrvDays, (d) => d.hrv.avg, inSet, `HRV, ${an}`, (v) => `${num(v)} ms`, false);
    split(rhrDays, (d) => d.rhr, inSet, `Resting HR, ${an}`, (v) => `${num(v, 1)} bpm`, true);
    split(swims, (s) => s.e, inSet, `Swim efficiency, ${an}`, (v) => num(v, 3), false);
  });
  return sets.map((s) => ({ ...s, ok: s.a.length >= HV.pairMinN && s.b.length >= HV.pairMinN, ma: avg(s.a), mb: avg(s.b) }));
}
