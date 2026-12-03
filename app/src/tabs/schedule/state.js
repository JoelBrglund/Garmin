// Schedule tab: the plan is saved in localStorage (not reactive), so the tab keeps a counter and redraws when it changes.
import { signal } from "@preact/signals";

export const rev = signal(0);
/** Runs a saving action, then redraws the tab. Returns what the action returned. */
export function edit(fn) {
  const out = fn();
  rev.value += 1;
  return out;
}
