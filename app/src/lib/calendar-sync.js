// Google Calendar sync. Keeps the next 7 days of training in your Google Calendar as all-day "Training" events.
//
// How it works: whenever the plan changes (add, remove, move, skip, goal change) or a new day starts, the app works out
// which of the next 7 days have training and sends that list to a small script in your own Google account
// (calendar-bridge/Code.gs). The script makes the calendar match: it adds missing events, removes outdated ones, never
// creates duplicates and never touches events it did not create. See calendar-bridge/SETUP.md.
//
// The link and secret come from the encrypted data (DATA.calendar), so they are never public. Without them
// everything here stays silent. No DOM: the card in tabs/schedule/CalendarCard.jsx shows the status through subscribeCalendar().

import { calendarWanted } from "./schedule.js";
import { DATA } from "./state.js";
import { store } from "./util.js";

const CAL = {
  key: "garmin-calendar-sync-v1",
  fallbackTitle: "Training",
  debounceMs: 900,
  timeoutMs: 40000,
  retryMs: [5000, 15000, 45000, 120000, 300000], // then every 5 minutes
};
const calRun = { timer: null, retryTimer: null, busy: false, dirty: false, retries: 0, status: "idle", message: "", pending: null, offline: false };

function calConfig() {
  const c = DATA && DATA.calendar;
  return c && /^https:\/\/script\.google\.com\//.test(c.url || "") && c.secret ? c : null;
}
function calLoad() {
  try { return JSON.parse(store.get(CAL.key) || "null") || {}; } catch { return {}; }
}
function calSave(o) { store.set(CAL.key, JSON.stringify(o)); }

const calSig = (w) => `${w.from}|${w.events.map((e) => `${e.day}=${e.title}`).join("|")}`;

const listeners = new Set();
/** Calls fn() whenever the status changes (the card redraws); returns the unsubscribe function. */
export function subscribeCalendar(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function calSetStatus(status, message = "") {
  calRun.status = status; calRun.message = message;
  listeners.forEach((fn) => fn());
}
export const calendarBusy = () => calRun.status === "syncing";
export const calendarConfigured = () => !!calConfig();
export function calendarStatusText() {
  if (!calConfig()) return "Not set up";
  const last = calLoad();
  const when = last.at ? new Date(last.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  if (calRun.status === "syncing") return "Syncing…";
  if (calRun.status === "retry") return `${(calRun.message || "Could not reach Google").replace(/\.$/, "")}. Trying again automatically.`;
  if (calRun.status === "error") return calRun.message;
  if (calRun.status === "ok" && calRun.message) return calRun.message;
  return last.sig ? `Up to date${when ? ` (last sync ${when})` : ""}` : "Ready. Press Sync now to start.";
}

async function calCall(payload) {
  const cfg = calConfig();
  if (!cfg) throw Object.assign(new Error("Calendar sync is not set up."), { fatal: true });
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), CAL.timeoutMs);
  let res, text;
  try {
    // text/plain keeps this a "simple" request, so the browser sends no preflight (Apps Script cannot answer one)
    res = await fetch(cfg.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...payload, secret: cfg.secret }), signal: ctl.signal, redirect: "follow", credentials: "omit" });
    text = await res.text();
  } finally { clearTimeout(t); }
  let out = null;
  try { out = JSON.parse(text); } catch { /* not JSON */ }
  if (!out) throw Object.assign(new Error(res.ok ? "Google did not answer as expected. Deploy the script again with access set to Anyone." : `Google returned an error (${res.status}). Try again in a few minutes.`), { fatal: res.ok });
  if (!out.ok) throw Object.assign(new Error(out.error === "unauthorized" ? "Google rejected the secret. Make the secret in the script identical to the GOOGLE_CALENDAR_SECRET key." : `Calendar script error: ${out.error}`), { fatal: out.error === "unauthorized" || out.error === "bad request" });
  return out;
}

function calScheduleRetry() {
  clearTimeout(calRun.retryTimer);
  const wait = CAL.retryMs[Math.min(calRun.retries, CAL.retryMs.length - 1)];
  calRun.retries++;
  calRun.retryTimer = setTimeout(() => calendarSync("retry"), wait);
}

// Make the calendar match the plan. reason: "edit" | "open" | "retry" | "manual"
export async function calendarSync(reason = "edit") {
  if (!calConfig()) return;
  if (calRun.busy) { calRun.dirty = true; return; }
  const w = calendarWanted(), sig = calSig(w), last = calLoad();
  if (reason !== "manual" && last.sig === sig) { if (calRun.status !== "ok") calSetStatus("idle"); return; } // nothing changed
  calRun.busy = true; calRun.dirty = false;
  clearTimeout(calRun.retryTimer);
  calSetStatus("syncing");
  try {
    const r = await calCall({ action: "sync", from: w.from, to: w.to, events: w.events });
    calSave({ ...calLoad(), sig, at: Date.now(), base: sig });
    calRun.retries = 0;
    calSetStatus("ok", `Synced just now: ${w.events.length} session${w.events.length === 1 ? "" : "s"}${r.created || r.deleted || r.updated ? ` (${[r.created && `${r.created} added`, r.updated && `${r.updated} updated`, r.deleted && `${r.deleted} removed`].filter(Boolean).join(", ")})` : ""}`);
  } catch (e) {
    const msg = e.name === "AbortError" ? "Google took too long to answer" : e.message || "Sync failed";
    if (e.fatal) { calRun.retries = 0; calSetStatus("error", msg); } // retrying a wrong secret or setup mistake is pointless
    else { calSetStatus("retry", msg); calScheduleRetry(); }
  } finally {
    calRun.busy = false;
    if (calRun.dirty && calConfig()) calendarSyncSoon("edit");
  }
}

// Called after anything that may change the plan. Waits a moment so quick changes become one request.
// A device that has never synced does not start on its own (it could overwrite the calendar kept by your other device):
// it remembers the plan it saw first, and starts syncing once you change something here, or press Sync now.
export function calendarSyncSoon(reason = "edit") {
  if (!calConfig()) return;
  const last = calLoad();
  if (!last.sig) {
    let sig; try { sig = calSig(calendarWanted()); } catch { return; }
    if (!last.base) { calSave({ ...last, base: sig }); return; }
    if (last.base === sig) return;
  }
  clearTimeout(calRun.timer);
  calRun.timer = setTimeout(() => calendarSync(reason), CAL.debounceMs);
}

if (typeof window !== "undefined") window.addEventListener("online", () => { if (calRun.status === "retry") { calRun.retries = 0; calendarSync("retry"); } });

/** "Test connection": asks the script for the calendar name. */
export async function calendarTest() {
  calSetStatus("syncing");
  try { const r = await calCall({ action: "ping" }); calSetStatus("ok", `Connected to calendar “${r.calendar}”`); }
  catch (e) { calSetStatus("error", e.name === "AbortError" ? "Google took too long to answer" : e.message); }
}
/** "Sync now". */
export function calendarSyncNow() { calRun.retries = 0; return calendarSync("manual"); }
