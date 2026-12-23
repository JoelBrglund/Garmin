// The training plan as a signal. The saved edits live in localStorage (not reactive), so `rev` counts them: edit() runs a saving
// action and everything that shows the plan (Schedule, the header, the week board on Today) redraws. Built once per change.
import { computed, signal } from "@preact/signals";
import { buildSchedule, schedState } from "../lib/schedule.js";
import { data } from "./store.js";

export const rev = signal(0);
/** Runs a saving action, then redraws. Returns what the action returned. */
export function edit(fn) {
  const out = fn();
  rev.value += 1;
  return out;
}

export const plan = computed(() => {
  rev.value;
  if (!data.value) return null;
  try { return buildSchedule({ state: schedState() }); } catch { return null; } // a planner problem hides the plan, nothing else
});
