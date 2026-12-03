// Changing the saved plan (this device only): save, move, add and remove sessions. Every save also tells the Google
// Calendar sync, so the calendar follows the plan.

import { calendarSyncSoon } from "./calendar-sync.js";
import { SCH } from "./config.js";
import { baseKinds, climbMinutes, schedState } from "./schedule.js";
import { localToday, store } from "./util.js";

export const schedSave = (st) => {
  store.set(SCH.key, JSON.stringify(st));
  calendarSyncSoon("edit"); // keep Google Calendar in step (calendar-sync.js)
};

export function moveSession(from, kind, to) {
  const st = schedState(), a = baseKinds(from, st), b = baseKinds(to, st), i = a.indexOf(kind);
  if (i < 0 || from === to || b.includes(kind)) return false;
  a.splice(i, 1); b.push(kind);
  st.moves[from] = a; st.moves[to] = b;
  for (const bag of [st.done, st.custom]) if (bag[`${from}:${kind}`] !== undefined) { bag[`${to}:${kind}`] = bag[`${from}:${kind}`]; delete bag[`${from}:${kind}`]; }
  schedSave(st);
  return true;
}

export function addSession(date, kind, minutes) {
  const st = schedState(), list = baseKinds(date, st);
  if (list.includes(kind)) return false;
  list.push(kind);
  st.moves[date] = list;
  if (minutes) st.custom[`${date}:${kind}`] = minutes;
  schedSave(st);
  return true;
}

export function removeSession(date, kind) {
  const st = schedState(), list = baseKinds(date, st), i = list.indexOf(kind);
  if (i < 0) return false;
  list.splice(i, 1);
  st.moves[date] = list;
  for (const bag of [st.done, st.skip, st.custom]) delete bag[`${date}:${kind}`];
  schedSave(st);
  return true;
}

// ---- the other edits the Schedule tab makes (each one saves through schedSave, so the calendar follows) ----

/** Chooses a goal. Improve counts its easier-week cycle from today; any change restarts the bike progression. */
export function setGoal(goal) {
  const st = schedState();
  st.goal = goal;
  st.improveSince = goal === "improve" ? localToday() : null;
  st.capSince = null;
  schedSave(st);
}

/** Skips a session, or restores it when it was skipped. */
export function toggleSkip(id) {
  const st = schedState();
  if (st.skip[id]) delete st.skip[id]; else st.skip[id] = true;
  schedSave(st);
}

/** Ticks a session off by hand (climbing), or takes the tick away. */
export function toggleDone(id) {
  const st = schedState();
  if (st.done[id]) delete st.done[id]; else st.done[id] = true;
  schedSave(st);
}

/** Sets the length of a climbing session (90-240 min in 15 min steps; anything else is clamped). */
export function setClimbLength(id, value) {
  const st = schedState();
  st.custom[id] = climbMinutes(value);
  schedSave(st);
}

/** Back to the standard week: moves, skips and chosen lengths are cleared. Ticks and the goal stay. */
export function resetWeek() {
  const st = schedState();
  st.moves = {}; st.skip = {}; st.custom = {}; st.capSince = null;
  schedSave(st);
}

/** A missed swim or lift of the last days is added on a free day, and the missed one is marked skipped. */
export function catchUp(id, kind, to) {
  const st = schedState();
  st.moves[to] = [...baseKinds(to, st), kind];
  st.skip[id] = true;
  schedSave(st);
}

/**
 * The two dates the page remembers for the plan: when Improve started (the easier-week cycle counts from it) and when the
 * extra sessions first all hit their longest length (the bike progression counts from it). Returns true if it saved.
 */
export function trackProgress(plan) {
  const st = schedState();
  let changed = false;
  if (st.goal === "improve" && !st.improveSince) { st.improveSince = localToday(); changed = true; }
  if (plan.goal === "improve" && plan.capped && !plan.deload && !st.capSince) { st.capSince = plan.today; changed = true; }
  if (changed) schedSave(st);
  return changed;
}
