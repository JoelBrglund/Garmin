// Schedule tab model: everything the view shows that depends on the plan, as plain data. Pure: no DOM, no storage writes.
// The plan itself comes from lib/schedule.js (buildSchedule); the saved edits from lib/schedule-actions.js.
import { SCH } from "../../lib/config.js";
import { baseKinds, climbMinutes, scheduleAdherence, sessionTitle } from "../../lib/schedule.js";
import { dayDate, dur, fmtDay, num } from "../../lib/util.js";

export const weekday = (date) => fmtDay(date, { weekday: "short" });
export const dayNumber = (date) => fmtDay(date, { day: "numeric" });

/** The week strip: one entry per day with its badges, cardio load and a bar height (share of the busiest day). */
export function weekStrip(plan) {
  const live = (d) => d.items.filter((it) => !it.skipped);
  const loads = plan.days.map((d) => Math.round(live(d).reduce((s, it) => s + (it.load || 0), 0)));
  const top = Math.max(1, ...loads);
  return plan.days.map((d, k) => {
    const names = live(d).map((it) => `${sessionTitle(it)}${it.done ? " (done)" : ""}`), load = loads[k];
    return {
      date: d.date, today: d.i === 0, name: weekday(d.date), num: dayNumber(d.date), load, pct: Math.round((load / top) * 100),
      badges: d.items.map((it) => ({ kind: it.kind, done: !!it.done, skipped: !!it.skipped })),
      label: `${fmtDay(d.date)}${d.i === 0 ? ", today" : ""}: ${names.length ? names.join(", ") : "rest day"}${load ? `, cardio load ${num(load)}` : ""}. Show this day.`,
    };
  });
}

/** The tiles above the strip: planned cardio load against the target, and training time. */
export function planTiles(plan) {
  return { planned: plan.planned, target: plan.target, share: plan.target > 0 ? Math.min(1, plan.planned / plan.target) : 0, time: dur(plan.minutes * 60) };
}

/** One session row. `it` is a plan item; `date` its day. */
export function sessionRow(it, date) {
  const isClimb = it.kind === "climb";
  const done = !!it.done;
  return {
    id: it.id, date, kind: it.kind, title: sessionTitle(it), base: !!it.base, text: it.text || "",
    state: done ? "done" : it.skipped ? "skipped" : it.optional ? "optional" : "",
    minutes: (done && it.done.minutes) || it.minutes || 0,
    isClimb, climbLen: isClimb ? climbMinutes(it.minutes) : null,
    canMove: !!it.base, canRemove: !!it.base, canSkip: !it.base && !it.skipped, canRestore: !!it.skipped,
    canTick: isClimb && !done, canUntick: isClimb && done,
  };
}

/** The headline of a day section: "Wednesday", "2 Dec", and Today or Tomorrow. */
export function dayHead(d) {
  return { date: d.date, weekday: fmtDay(d.date, { weekday: "long" }), dateText: fmtDay(d.date, { day: "numeric", month: "short" }), today: d.i === 0, full: fmtDay(d.date) };
}

/** Last 7 days: planned sessions against what Garmin (or a tick) shows, with the actions a missed row offers. */
export function pastModel(st, plan, today) {
  const past = scheduleAdherence(st, today);
  const free = plan.days.find((d) => baseKinds(d.date, st).length === 0);
  const rows = past.map((p) => {
    const k = SCH.kinds[p.kind];
    const catchable = p.status === "missed" && (p.kind === "swim" || p.kind.startsWith("lift")) && !!free && (dayDate(today) - dayDate(p.date)) / 86400000 <= 3;
    const mins = p.status === "done" && p.done && p.done.minutes && p.kind !== "climb" ? p.done.minutes : 0;
    return {
      id: p.id, kind: p.kind, label: k.label, dateText: fmtDay(p.date), status: p.status,
      statusText: p.status === "done" ? (mins ? `Done, ${mins} min` : "Done") : p.status === "skipped" ? "Skipped" : "Missed",
      climbLen: p.kind === "climb" && p.status === "done" ? climbMinutes(p.done.minutes) : null,
      canSkip: p.status === "missed", canTick: p.status === "missed" && p.kind === "climb",
      catchUp: catchable ? { to: free.date, label: `Add on ${fmtDay(free.date, { weekday: "short" })}` } : null,
    };
  });
  const missed = rows.filter((r) => r.status === "missed").length, done = rows.filter((r) => r.status === "done").length;
  return { rows, missed, done, summary: rows.length ? `${done} done${missed ? `, ${missed} missed` : ""}` : "" };
}

/** What the "Add a session" sheet offers for a day: every kind, with its default length or a note that it asks for one. */
export function addChoices(date, st) {
  const cur = baseKinds(date, st);
  return Object.entries(SCH.kinds).map(([kind, v]) => ({
    kind, label: v.label, planned: cur.includes(kind), asks: kind === "bike" || kind === "run",
    note: cur.includes(kind) ? "Already planned this day" : kind === "bike" || kind === "run" ? "Choose a length" : `${SCH.minutes[kind]} min`,
  }));
}
export const ADD_LENGTHS = [30, 45, 60, 90];

/** The days a session can move to: the next 7, with what each already holds. */
export function moveChoices(plan, st, date, kind) {
  return plan.days.map((d) => {
    const cur = baseKinds(d.date, st);
    return { date: d.date, title: `${fmtDay(d.date)}${d.i === 0 ? " (today)" : ""}`, off: d.date === date || cur.includes(kind),
      note: d.date === date ? "Current day" : cur.length ? cur.map((k) => SCH.kinds[k].label).join(" + ") : "Free" };
  });
}

/** "Suggested now" line under the goal sentence, or null when the plan already follows the suggestion. */
export const suggestion = (plan, sug) => (sug.goal !== plan.goal ? { goal: sug.goal, label: SCH.goals[sug.goal].label, reason: sug.reason } : null);
