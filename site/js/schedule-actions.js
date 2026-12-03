// Changing the saved plan (this device only): save, move, add and remove sessions. Every save also tells the Google
// Calendar sync, so the calendar follows the plan.

import { calendarSyncSoon } from "../calendar-sync.js";
import { SCH } from "./config.js";
import { baseKinds, schedState } from "./schedule.js";
import { store } from "./util.js";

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
