// The app's shared state: a handful of Preact signals in one module. See docs/REBUILD.md "State" for why signals.
// Components read `.value` inside render (they re-render by themselves when it changes); services write it.
// Only this module assigns `data`, and it keeps lib/state.js (read by the pure modules) in step.
import { batch, signal } from "@preact/signals";
import { setData as setLibData } from "../lib/state.js";
import { hasDayData, localToday } from "../lib/util.js";

export const TABS = [
  { id: "today", label: "Today" },
  { id: "recovery", label: "Recovery" },
  { id: "training", label: "Training" },
  { id: "schedule", label: "Schedule" },
  // Strength is hidden on purpose (2026-12-03). Its code is kept in tabs/strength/ and VIEWS. To bring it back, add { id: "strength", label: "Strength" } here and in scripts/e2e.mjs.
];

/** "boot" (deciding), "locked" (lock screen) or "ready" (data on screen). */
export const phase = signal("boot");
export const lockMessage = signal("");
/** The decrypted data.json, or null while locked. */
export const data = signal(null);
export const tab = signal("today");
/** Selected day (any tab with a day picker) and selected night (sleep). ISO dates. */
export const day = signal(null);
export const night = signal(null);
/** The refresh line under the title: { text, kind: "" | "error" | "action" }. */
export const status = signal({ text: "", kind: "" });
export const refreshing = signal(false);
/** The open bottom sheet: { title, body } where body is a function returning vnodes, or null. */
export const sheet = signal(null);
/** A minute clock, so "Updated 5 min ago" moves on its own. */
export const clock = signal(Date.now());
if (typeof setInterval === "function") setInterval(() => { clock.value = Date.now(); }, 60000).unref?.(); // unref: lets Node tests exit

// The passphrase of this session lives only in memory (and in localStorage when "Remember" is on); it is not reactive.
let passphrase = null;
export const getPass = () => passphrase;
export const sync = { lastCheck: 0 };

/** Puts freshly decrypted data on screen: updates the pure-module copy, picks the day and night, and keeps the tab valid. */
export function setData(d, pass = passphrase) {
  passphrase = d ? pass : null;
  setLibData(d);
  batch(() => {
    data.value = d;
    if (!d) { day.value = null; night.value = null; return; }
    const todayStr = localToday();
    const dates = d.days.filter(hasDayData).map((x) => x.date);
    if (!day.value || !dates.includes(day.value)) day.value = dates.includes(todayStr) ? todayStr : dates[dates.length - 1];
    const nights = d.days.filter((x) => x.sleep).map((x) => x.date);
    if (!night.value || !nights.includes(night.value)) night.value = nights[nights.length - 1] || null;
    if (!TABS.some((t) => t.id === tab.value)) tab.value = "today";
  });
}

export function setStatus(text, kind = "", clearAfter = 0) {
  clearTimeout(setStatus.timer);
  status.value = { text, kind };
  if (clearAfter) setStatus.timer = setTimeout(() => { status.value = { text: "", kind: "" }; }, clearAfter);
}
