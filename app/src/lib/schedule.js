// The training plan: building the 7-day schedule from the fixed week, load history and the recovery verdict, plus the
// matching of Garmin sessions to planned ones. No DOM; it reads the saved plan state through schedState() (storage is
// only touched when a function is called, never at import time). Tuning lives in config.js (SCH, TEMPO).

import { SCH, TEMPO } from "./config.js";
import { DATA } from "./state.js";
import {
  actDate,
  actTime,
  addDays,
  dayDate,
  humanize,
  isStrength,
  isSwim,
  localToday,
  median,
  nz,
  store
} from "./util.js";

/* ---------- What the plan reads from the data layer ----------
   The planner no longer works out readiness or training status itself. It reads two results the Python summary already
   holds (docs/DATA.md): the recovery verdict level (go / steady / easy / unknown) and the aerobic training numbers.
   Without a summary it plans from the standard week and the fallback target. */
const DAY_MS = 86400000;
export function planInputs(today) {
  const sum = DATA.summary || null, rec = sum && sum.recovery, tr = sum && sum.training;
  const verdict = rec && rec.verdict && rec.verdict.level;
  const fresh = rec && rec.date && (dayDate(today) - dayDate(rec.date)) / DAY_MS <= SCH.verdictMaxAgeDays; // an old verdict says nothing about today
  const level = SCH.levels.includes(verdict) && fresh ? verdict : "unknown";
  const load = (tr && tr.load) || {};
  const train = {
    key: (tr && tr.status && tr.status.key) || null,
    ratio: nz(load.ratio) ? load.ratio : null,
    chronic: nz(load.cardio_weekly_avg_28d) ? load.cardio_weekly_avg_28d : 0,
    load7: nz(load.cardio_7d) ? load.cardio_7d : 0,
  };
  return { level, train };
}

// Which Garmin activities count as each planned session (climbing isn't on Garmin: you tick it).
const SCH_MATCH = {
  "lift-upper": (a) => isStrength(a), "lift-lower": (a) => isStrength(a),
  swim: (a) => isSwim(a), bike: (a) => /cycl|bik/.test(a.type), run: (a) => /run|treadmill|jog/.test(a.type), climb: () => false,
};

// A climbing length from saved state or the picker: not a number = the default 105; otherwise rounded to the 15 min grid and kept within 90-240.
export function climbMinutes(v) {
  const { min, max, step } = SCH.climbRange, n = typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN;
  if (!Number.isFinite(n)) return SCH.minutes.climb;
  return Math.min(max, Math.max(min, min + Math.round((n - min) / step) * step));
}
export const climbLengths = () => { const { min, max, step } = SCH.climbRange; return [...Array((max - min) / step + 1)].map((_, i) => min + i * step); };

export function schedState() {
  let saved = null;
  try { saved = JSON.parse(store.get(SCH.key) || "null"); } catch { saved = null; }
  const st = { goal: "improve", moves: {}, done: {}, skip: {}, custom: {}, improveSince: null, capSince: null, ...(saved || {}) };
  if (!SCH.goals[st.goal]) st.goal = "improve";
  const cutoff = addDays(localToday(), -14);
  [st.moves, st.done, st.skip, st.custom].forEach((o) => Object.keys(o).forEach((k) => { if (k.slice(0, 10) < cutoff) delete o[k]; }));
  return st;
}

export const baseKinds = (date, st) => (st.moves[date] ? [...st.moves[date]] : [...(SCH.skeleton[dayDate(date).getUTCDay()] || [])]);

// Your own load per minute (from your history) for turning a planned session into an expected load.
function loadPerMin(kind, hard) {
  const pick = { swim: SCH_MATCH.swim, bike: SCH_MATCH.bike, run: SCH_MATCH.run }[kind];
  const fallback = { swim: [1.3, 2.2], bike: [1.3, 1.8], run: [1.3, 3.0] }[kind];
  const rates = DATA.activities.filter((a) => pick(a) && a.activityTrainingLoad > 0 && actTime(a) > 600)
    .filter((a) => ((a.aerobicTrainingEffect || 0) >= 3) === hard).map((a) => a.activityTrainingLoad / (actTime(a) / 60));
  return rates.length >= 3 ? median(rates) : fallback[hard ? 1 : 0];
}

function doneFor(date, kind, st) {
  if (kind === "climb") return st.done[`${date}:climb`] ? { manual: true, minutes: climbMinutes((st.custom || {})[`${date}:climb`]) } : null;
  const a = DATA.activities.find((x) => actDate(x) === date && SCH_MATCH[kind](x));
  return a ? { minutes: Math.round(actTime(a) / 60), load: a.activityTrainingLoad || 0, name: a.activityName || humanize(a.type) } : null;
}

export function zoneText(n) { // heart-rate range of zone n (from your Garmin zones)
  const z = (DATA.hrZones || []).find((x) => x.sport === "RUNNING") || (DATA.hrZones || [])[0];
  if (!z) return "";
  const lo = z[`zone${n}Floor`], hi = n < 5 ? z[`zone${n + 1}Floor`] - 1 : z.maxHeartRateUsed;
  return nz(lo) && nz(hi) ? ` (${lo}–${hi} bpm)` : "";
}

export function tempoSet(step, minutes) {
  const main = minutes - step.warm - step.cool, rep = Math.floor((main - (step.reps - 1) * step.gap) / step.reps);
  if (rep < 2) return `Warm up easily, then ride hard but controlled for about ${Math.max(5, Math.round(minutes / 3))} min, then cool down. (${minutes} min in total.)`;
  const left = main - step.reps * rep - (step.reps - 1) * step.gap, warm = step.warm + Math.ceil(left / 2), cool = step.cool + Math.floor(left / 2);
  const bpm = zoneText(step.zone).replace(/^ \(|\)$/g, ""), zone = `zone ${step.zoneEnd ? `${step.zone}–${step.zoneEnd}` : step.zone}${bpm ? `, ${bpm}` : ""}`;
  return `${warm} min easy, ${step.reps} × ${rep} min ${step.hard} (${zone}), ${step.gap} min easy between, ${cool} min easy to finish. (${warm + step.reps * rep + (step.reps - 1) * step.gap + cool} min in total.)`;
}

// Cardio load of the 4 weeks before today, newest week first.
function cardioBlocks(today) {
  const out = [0, 0, 0, 0];
  DATA.activities.forEach((a) => {
    if (isStrength(a)) return;
    const age = (dayDate(today) - dayDate(actDate(a))) / 86400000;
    if (age >= 1 && age <= 28) out[Math.ceil(age / 7) - 1] += a.activityTrainingLoad || 0;
  });
  return out;
}
// Easier week due: the last 3 weeks were all normal (at least 85% of your 4-week average), so the next one is a lighter one.
function deloadDue(today, st) {
  if (!st.improveSince || st.improveSince > addDays(today, -21)) return false; // counts from when Improve was chosen: three weeks of building first
  if (!DATA.days.length || DATA.days[0].date > addDays(today, -28)) return false; // needs four weeks of data
  const b = cardioBlocks(today), avg4 = b.reduce((x, y) => x + y, 0) / 4;
  return avg4 > 0 && b.slice(0, SCH.deload.after).every((x) => x >= SCH.deload.minShare * avg4);
}
// Completed hard bike sessions (Garmin training effect 3+) from `since` until today.
const hardBikesSince = (since, today) => DATA.activities.filter((a) => SCH_MATCH.bike(a) && (a.aerobicTrainingEffect || 0) >= 3 && actDate(a) >= since && actDate(a) <= today).length;

function describe(it, G) {
  if (it.kind === "swim") return ""; // team session: the coach sets it
  if (it.kind === "bike") return it.role === "tempo" ? tempoSet(TEMPO[(it.level || 1) - 1], it.minutes) : `Easy bike in zone 2${zoneText(2)}. You should be able to hold a conversation.`;
  if (it.kind === "run") return `Easy run in zone 2${zoneText(2)}, conversational pace.${it.base ? "" : " Short and easy to keep treadmill mileage low."}`;
  if (it.kind === "climb") return "Rock climbing. Garmin doesn't record it, so tick it off yourself when you finish.";
  return G.lift || "";
}

/* ---------- Building the week ----------
   buildSchedule() runs these steps in order; the shared pieces (days, goal settings, target, ceiling) travel in `ctx`. */

const has = (d, k) => d.items.some((x) => x.kind === k);
// Cardio load planned for the week so far: what is already done today plus every session not done or skipped.
const planTotal = ({ days, doneToday }) => doneToday + days.reduce((s, d) => s + d.items.filter((it) => !it.done && !it.skipped && nz(it.load)).reduce((x, it) => x + it.load, 0), 0);

// Improve builds for three normal weeks, then the next week is easier (about 70% of target, lighter lifts, short optional cardio).
function goalSettings(goal, deload) {
  const goalBase = SCH.goals[goal];
  return deload ? { ...goalBase, mult: SCH.deload.mult, addOn: SCH.goals.recover.addOn, tempo: false, freeDay: false, lift: SCH.goals.recover.lift } : goalBase;
}

// The next 7 days with the standard sessions of each day.
const emptyWeek = (today, st) => [...Array(7)].map((_, i) => {
  const date = addDays(today, i);
  return { i, date, items: baseKinds(date, st).map((kind) => ({ kind, base: true })), notes: [], warnings: [] };
});

// Legs count as tired on a lower-lift day and the day after it.
function legTracker(days, st) {
  const prevLower = (d) => (d.i > 0 ? has(days[d.i - 1], "lift-lower") : baseKinds(addDays(d.date, -1), st).includes("lift-lower"));
  return { prevLower, legsTired: (d) => has(d, "lift-lower") || prevLower(d) };
}

// Gives every standard session its id, done/skipped state, length, load and text. Swims are team sessions: behind the
// scenes the swim where the legs are fresh (Thursday) counts as the hard one, the other as easy. Returns the hard swim's date.
function markStandardSessions(days, st, G, legsTired) {
  const hardSwim = days.find((d) => has(d, "swim") && !legsTired(d));
  const qDate = hardSwim ? hardSwim.date : null;
  days.forEach((d) => d.items.forEach((it) => {
    it.id = `${d.date}:${it.kind}`;
    it.done = doneFor(d.date, it.kind, st);
    it.skipped = !!st.skip[it.id];
    it.minutes = it.kind === "climb" ? climbMinutes((st.custom || {})[it.id]) : (st.custom || {})[it.id] || SCH.minutes[it.kind]; // a climb's length is chosen per date (kept in st.custom)
    if (it.kind === "swim") {
      const q = d.date === qDate;
      it.role = q ? "quality" : "easy";
      it.after = legsTired(d);
      it.hard = q;
      it.load = Math.round(it.minutes * loadPerMin("swim", q));
    } else if (it.kind === "bike" || it.kind === "run") { // sessions you added yourself
      it.role = "easy";
      it.perMin = loadPerMin(it.kind, false);
      it.load = Math.round(it.minutes * it.perMin);
    }
    it.text = describe(it, G);
  }));
  return qDate;
}

// Cardio target for the 7 days, kept close to what your body is used to, and the safe ceiling above it.
function cardioTarget(today, G, ts, readyLow) {
  const doneToday = DATA.activities.filter((a) => actDate(a) === today && !isStrength(a)).reduce((s, a) => s + (a.activityTrainingLoad || 0), 0);
  // One easy week among the last four (planned or not) shouldn't drag the target down: build from the other three weeks.
  // (A near-empty week, like time off, is not an easy week: that one keeps the careful ramp-back below.)
  const blocks = cardioBlocks(today), sum4 = blocks.reduce((x, y) => x + y, 0), lowest = Math.min(...blocks), others = (sum4 - lowest) / 3;
  const easyWeek = ts.chronic > 0 && lowest < SCH.deload.minShare * (sum4 / 4) && lowest >= 0.6 * others;
  const basis = easyWeek ? others : ts.chronic;
  let target = basis > 0 ? basis * G.mult : 250 * G.mult;
  if (ts.chronic > 0 && !easyWeek) target = Math.min(target, Math.max(ts.load7, ts.chronic * 0.85) * SCH.maxRamp);
  const adj = (readyLow ? 0.9 : 1) * (ts.ratio > 1.5 ? 0.85 : 1);
  target *= adj;
  // Never plan more than 15% above your recent average (recover: 5% above its target).
  const ceiling = G.mult >= 1 ? (basis > 0 ? basis : 250) * 1.15 * adj : target * 1.05;
  return { target, ceiling, doneToday };
}

// Days that can take extra cardio after an upper lift or climbing (never after lower lifts, on swim days or on days with a bike/run).
const extraCardioSlots = (days) => {
  const active = (d, k) => d.items.some((x) => x.kind === k && !x.skipped); // a skipped lift or climb gets no "after" cardio
  return days.filter((d) => (active(d, "lift-upper") || active(d, "climb")) && !has(d, "lift-lower") && !has(d, "swim") && !has(d, "bike") && !has(d, "run"));
};
// The one day for the tempo bike: at least 2 days from the harder swim, not after a lower lift, as far from the swim as possible.
function pickTempoDate({ days, G, readyLow, qDate, legs }, slots) {
  if (!G.tempo || readyLow) return null;
  const qIdx = qDate ? days.find((d) => d.date === qDate).i : null;
  const c = slots.filter((d) => (qIdx === null || Math.abs(d.i - qIdx) >= 2) && !legs.prevLower(d))
    .sort((a, b) => (qIdx === null ? 0 : Math.abs(b.i - qIdx) - Math.abs(a.i - qIdx)) || a.i - b.i);
  return c.length ? c[0].date : null;
}
// Nov-Apr running is on a treadmill, so runs stay short then.
const runCapFor = (today) => (SCH.winter.includes(dayDate(today).getUTCMonth()) ? SCH.treadmillMin : SCH.outdoorRunMin);

function addOnSession(ctx, d, kind, role, minutes, perMin, optional) {
  const it = { kind, base: false, role, minutes: Math.min(SCH.addOnMax, minutes), hard: role === "tempo", optional, perMin };
  it.id = `${d.date}:${kind}`;
  it.done = doneFor(d.date, kind, ctx.st);
  it.skipped = !!ctx.st.skip[it.id];
  it.load = Math.round(it.minutes * perMin);
  it.text = describe(it, ctx.G);
  d.items.push(it);
  return it;
}

// Pass 1: every eligible lift/climbing day gets a session at its shortest length, as long as the week stays under the ceiling.
function addShortestExtras(ctx, slots, runCap) {
  const { days, G, today, readyLow, ceiling, legs } = ctx;
  const tempoDate = pickTempoDate(ctx, slots);
  const recentRun = DATA.activities.some((a) => SCH_MATCH.run(a) && (dayDate(today) - dayDate(actDate(a))) / 86400000 < SCH.runEveryDays && actDate(a) <= today);
  let runPlanned = days.filter((d) => has(d, "run")).length;
  const bikeEasy = loadPerMin("bike", false);
  slots.forEach((d) => {
    if (readyLow && d.i <= 1) { d.notes.push("Recovery says take it easy, so no extra cardio today."); return; }
    const isTempo = d.date === tempoDate, lo = G.addOn[0];
    const runOk = G.mult >= 1 && !readyLow && !isTempo && runPlanned === 0 && !recentRun && !legs.legsTired(d); // keeps treadmill running low
    const kind = runOk ? "run" : "bike", perMin = runOk ? loadPerMin("run", false) : isTempo ? loadPerMin("bike", true) : bikeEasy;
    const minutes = runOk ? Math.min(lo, runCap) : lo;
    if (planTotal(ctx) + minutes * perMin > ceiling) { d.notes.push("Extra cardio here would push this week's load too high."); return; }
    if (runOk) runPlanned++;
    addOnSession(ctx, d, kind, kind === "run" ? "easy" : isTempo ? "tempo" : "easy", minutes, perMin, G.addOn[0] < 30);
  });
}
// Pass 2: lengthen those sessions (never above 45 min or the ceiling) while the week is short of its target.
function lengthenExtras(ctx, runCap) {
  const { days, G, target, ceiling } = ctx;
  for (let grew = true; grew && planTotal(ctx) < target;) {
    grew = false;
    for (const d of days) for (const it of d.items) {
      if (it.base || it.skipped || it.done || planTotal(ctx) >= target) continue;
      const cap = Math.min(G.addOn[1], SCH.addOnMax, it.kind === "run" ? runCap : SCH.addOnMax);
      if (it.minutes + 5 > cap || planTotal(ctx) + 5 * it.perMin > ceiling) continue;
      it.minutes += 5; it.load = Math.round(it.minutes * it.perMin); grew = true;
    }
  }
}
// A free day gets an optional easy session only when the week is still clearly short of its target.
function addFreeDaySession(ctx) {
  const { days, G, verdict, readyLow, target, ceiling } = ctx;
  if (!G.freeDay || !SCH.freeDayLevels.includes(verdict)) return;
  const bikeEasy = loadPerMin("bike", false);
  const fd = days.find((d) => d.items.length === 0 && !(d.i <= 1 && readyLow));
  const gap = target - planTotal(ctx);
  const minutes = Math.max(30, Math.min(45, Math.round(gap / bikeEasy / 5) * 5));
  if (fd && gap > target * 0.12 && planTotal(ctx) + minutes * bikeEasy <= ceiling) addOnSession(ctx, fd, "bike", "easy", minutes, bikeEasy, true);
}

// Volume maxed out (every extra session at its longest, target still not reached)? Then the weekly bike session gets harder instead.
// Progression counts from the day the volume first maxed out (st.capSince, saved by the page); it restarts after two months without a hard bike.
function progressBike(ctx, runCap) {
  const { days, st, today, G, target, ceiling, readyLow } = ctx;
  const capSince = st.capSince && !(hardBikesSince(addDays(today, -56), today) === 0 && st.capSince <= addDays(today, -56)) ? st.capSince : null;
  const allItems = days.flatMap((d) => d.items);
  const tempoItem = allItems.find((it) => it.role === "tempo" && !it.skipped && !it.done);
  const extras = allItems.filter((it) => !it.base && !it.skipped && !it.done);
  const maxed = extras.length > 0 && extras.every((it) => it.minutes >= Math.min(G.addOn[1], it.kind === "run" ? runCap : SCH.addOnMax));
  const capped = maxed && !readyLow && planTotal(ctx) < target * 0.97;
  let level = 1;
  if (tempoItem) {
    const hardRate = loadPerMin("bike", true);
    if (capSince) level = Math.min(TEMPO.length, 1 + Math.floor(hardBikesSince(capSince, today) / SCH.hardBikeEvery));
    const loadAt = (lv) => Math.round((lv > 1 ? SCH.addOnMax : tempoItem.minutes) * hardRate * SCH.tempoLoad[lv - 1]);
    while (level > 1 && planTotal(ctx) - tempoItem.load + loadAt(level) > ceiling) level--; // never past the safe ceiling
    if (level > 1) tempoItem.minutes = SCH.addOnMax; // the harder sessions need the full 45 minutes
    tempoItem.level = level; tempoItem.perMin = hardRate * SCH.tempoLoad[level - 1];
    tempoItem.load = Math.round(tempoItem.minutes * tempoItem.perMin);
    tempoItem.title = TEMPO[level - 1].name; tempoItem.text = describe(tempoItem, G);
  }
  return { tempoItem, level, capped };
}

// Rest-day notes and the text of the lifts.
function finishDays(days, G) {
  days.forEach((d) => {
    if (d.items.length === 0 && !d.notes.length) d.notes.push("Rest day.");
    d.items.filter((it) => it.kind.startsWith("lift")).forEach((it) => {
      it.text = `${it.kind === "lift-upper" ? "Upper body" : "Lower body"} lift. ${G.lift || (it.kind === "lift-lower" ? "Keep the swim easy afterwards." : "")}`.trim();
    });
  });
}

// Warnings for the current layout (never blocking). Only "no rest day" is left. The old "lower lift the day before your
// harder swim" and "two hard sessions in a row" warnings could never fire: the harder swim is by definition on a day with
// fresh legs, and the one tempo bike is kept two days from it. They were removed (docs/tabs/schedule.md).
function planWarnings(days, today) {
  const warnings = [];
  if (days.every((d) => d.items.some((x) => x.base))) warnings.push({ date: today, text: "No rest day in the next 7 days." });
  return warnings;
}

// The "how the plan is made" sentence under the plan.
function whyText({ G, planned, target, ceiling, ts, readyLow, deload, tempoItem, level }) {
  const why = [`${G.label}: about ${planned} cardio load planned against a target of ${Math.round(target)} (your 4-week average is ${Math.round(ts.chronic)}).`];
  if (planned > target * 1.03) why.push(`Each extra session starts at its shortest length, so the week lands a little above the target but under the safe limit of ${Math.round(ceiling)}.`);
  if (readyLow) why.push("Recovery says take it easy, so the next two days stay easy.");
  if (ts.ratio > 1.5) why.push("Recent load is high, so the plan eases off.");
  if (ts.ratio !== null && ts.ratio < 0.8) why.push("Recent load is low, so the plan builds back gradually.");
  if (deload) why.push("Easier week: you've had three normal weeks in a row, so this one is about 70% with lighter lifts and short optional cardio.");
  if (tempoItem && level > 1) why.push(`Weekly volume is maxed out, so the bike session is now "${TEMPO[level - 1].name}" (step ${level} of ${TEMPO.length}).`);
  return why.join(" ");
}

export function buildSchedule(opts = {}) {
  const st = opts.state || schedState(), today = opts.today || localToday();
  const goal = opts.goal || st.goal;
  const deload = goal === "improve" && deloadDue(today, st);
  const G = goalSettings(goal, deload);
  const { level: verdict, train: ts } = planInputs(today);
  const readyLow = SCH.lowLevels.includes(verdict);
  const days = emptyWeek(today, st);
  const legs = legTracker(days, st);
  const qDate = markStandardSessions(days, st, G, legs.legsTired);
  const { target, ceiling, doneToday } = cardioTarget(today, G, ts, readyLow);
  const ctx = { st, today, G, days, verdict, readyLow, qDate, legs, target, ceiling, doneToday };

  // Extra cardio after upper lifts and climbing (30-45 min, never after lower lifts or on swim days).
  const runCap = runCapFor(today);
  addShortestExtras(ctx, extraCardioSlots(days), runCap);
  lengthenExtras(ctx, runCap);
  addFreeDaySession(ctx);
  const { tempoItem, level, capped } = progressBike(ctx, runCap);
  finishDays(days, G);
  const warnings = planWarnings(days, today);

  const planned = Math.round(planTotal(ctx));
  const minutes = days.reduce((s, d) => s + d.items.filter((it) => !it.skipped && it.minutes).reduce((x, it) => x + it.minutes, 0), 0);
  const why = whyText({ G, planned, target, ceiling, ts, readyLow, deload, tempoItem, level });
  return { goal, deload, capped, tempoLevel: level, G, days, target: Math.round(target), ceiling: Math.round(ceiling), planned, minutes, warnings, why, ts, verdict, readyLow, qDate, today };
}

// A goal to suggest from the training numbers (planInputs().train) and the recovery verdict level.
export function suggestGoal(ts, level) {
  if (SCH.lowLevels.includes(level) || ts.key === "overreaching" || (ts.ratio !== null && ts.ratio > 1.5))
    return { goal: "recover", reason: "Recovery says take it easy, or recent load is high." };
  if (ts.key === "unproductive") return { goal: "maintain", reason: "Your fitness signals are slipping at normal load, so hold steady and recover well before pushing." };
  if (ts.key === "detraining" || ts.key === "recovery") return { goal: "improve", reason: "Recent load is low, so this is a good time to build back." };
  return { goal: "improve", reason: "Load and recovery both look good for building." };
}

// Last 7 days: what was planned vs what Garmin (or your ticks) shows.
export function scheduleAdherence(st, today) {
  const out = [];
  for (let k = 7; k >= 1; k--) {
    const date = addDays(today, -k);
    baseKinds(date, st).forEach((kind) => {
      const id = `${date}:${kind}`, done = doneFor(date, kind, st);
      out.push({ id, date, kind, done, status: done ? "done" : st.skip[id] ? "skipped" : "missed" });
    });
    // Cardio you did that wasn't a standard session (e.g. the extra bike after a lift) still belongs in the list.
    const planned = baseKinds(date, st);
    ["swim", "bike", "run"].filter((kind) => !planned.includes(kind)).forEach((kind) => {
      DATA.activities.filter((x) => actDate(x) === date && SCH_MATCH[kind](x)).forEach((x, n) => {
        out.push({ id: `${date}:${kind}:extra${n}`, date, kind, extra: true, status: "done",
          done: { minutes: Math.round(actTime(x) / 60), load: x.activityTrainingLoad || 0, name: x.activityName || humanize(x.type) } });
      });
    });
  }
  return out;
}

// The name a session goes by on the Schedule page (also used for the Google Calendar event).
export const sessionTitle = (it) => it.title || (it.kind === "bike" && it.role === "tempo" ? "Tempo bike" : it.kind === "bike" && !it.base ? "Easy bike" : SCH.kinds[it.kind].label);

// One all-day event per session, named like the Schedule page: "Lower lift 60 min", "Swim 60 min", on its own line each day.
// Skipped and optional sessions are left out. Sessions already done still count (with their planned length, so the
// title does not change after you have trained).
export function calendarWanted(st = schedState(), today = localToday()) {
  const plan = buildSchedule({ state: st, today });
  const events = [];
  plan.days.forEach((d) => d.items.filter((it) => !it.skipped && !it.optional)
    .forEach((it) => events.push({ day: d.date, title: `${sessionTitle(it)}${it.minutes ? ` ${it.minutes} min` : ""}` })));
  return { from: today, to: addDays(today, 6), events, days: [...new Set(events.map((e) => e.day))] };
}
