/* ---------- Refreshing ----------
   The refresh button first reloads the copy on the website. If that has nothing new, it asks
   GitHub to run the update workflow now (using the key stored inside the encrypted data) and
   waits for the new data to be published, which takes about 2-3 minutes. */

import { calendarSyncSoon } from "../calendar-sync.js";
import { FRESH_FETCH_MIN, PASS_KEY, SYNC_STALE_MIN } from "./config.js";
import { decrypt, loadBlob } from "./crypto.js";
import { showLock } from "./lock.js";
import { prepare } from "./prepare.js";
import { DATA, PASS, setData, sync } from "./state.js";
import { setStatus, showUpdated } from "./status.js";
import { $, render } from "./ui.js";
import { checkForUpdate } from "./updates.js";
import { clockReal, fmtDay, localToday, pad2, relDay, store } from "./util.js";

let needSync = false; // set after telling the user to sync their watch, so their next refresh fetches straight away

// Minutes between the Garmin fetch and the newest data the watch had delivered by then.
const syncGap = (d) => (d.lastSync ? (new Date(d.generatedAt) - d.lastSync) / 60000 : null);
const syncStale = (d) => { const g = syncGap(d); return g !== null && g > SYNC_STALE_MIN; };

function whenText(ms) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: DATA.timezone }).format(new Date(ms)), t = localToday();
  const clock = clockReal(ms);
  return day === t ? clock : (relDay(day) === "Yesterday" ? `yesterday ${clock}` : `${fmtDay(day)} ${clock}`);
}

function syncMessage(d, prefix = "") {
  const mins = Math.max(1, Math.round((Date.now() - d.lastSync) / 60000));
  const age = mins >= 60 ? `${Math.floor(mins / 60)} h ${pad2(mins % 60)} min` : `${mins} min`;
  return `${prefix}Garmin's newest data from your watch is from ${whenText(d.lastSync)} (${age} ago). Open the Garmin Connect app to sync your watch, then press refresh again.`;
}

// Called when new data has arrived: confirm, or ask for a watch sync if the watch is behind.
function finishUpdate() {
  if (syncStale(DATA)) { needSync = true; return setStatus(syncMessage(DATA, "Updated, but "), "action", 0); }
  needSync = false;
  return setStatus("Updated with the latest data.", "", 5000);
}

const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
const minutesSince = (iso) => (Date.now() - new Date(iso)) / 60000;

// Reloads data.enc. Redraws only if it is newer, so scroll position and open details are kept otherwise.
async function reloadData() {
  const fresh = await decrypt(await loadBlob(), PASS);
  sync.lastCheck = Date.now();
  if (fresh.generatedAt === DATA.generatedAt) { showUpdated(); return false; } // nothing new: keep the data (and its Hevy links) as is
  setData(fresh); prepare(); render();
  return true;
}

async function github(r, path, options = {}) {
  let res;
  try {
    res = await fetch(`https://api.github.com/repos/${r.repo}/actions/${path}`, { ...options, cache: "no-store",
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${r.token}`, "X-GitHub-Api-Version": "2022-11-28" } });
  } catch { throw new Error("Couldn't reach GitHub - check your internet connection."); }
  if (res.status === 401) throw new Error("The refresh key has expired or is wrong - make a new one (see CLAUDE.md).");
  if (res.status === 403 || res.status === 404) throw new Error("The refresh key isn't allowed to start updates - it needs Actions: Read and write.");
  if (!res.ok) throw new Error(`GitHub didn't accept the request (HTTP ${res.status}).`);
  return res.status === 204 ? null : res.json().catch(() => null);
}
const latestRun = async (r) => (await github(r, `workflows/${r.workflow}/runs?per_page=1`))?.workflow_runs?.[0] || null;

async function refresh() {
  if (sync.refreshing || !DATA) return;
  checkForUpdate();
  sync.refreshing = true;
  const btn = $("#refresh-btn");
  btn.classList.add("busy"); btn.setAttribute("aria-busy", "true");
  try {
    if (!navigator.onLine) return setStatus("You're offline - showing the last saved data.", "", 6000);
    setStatus("Checking for new data…");
    if (await reloadData()) return finishUpdate();
    const r = DATA.refresh;
    const fresh = minutesSince(DATA.generatedAt) < FRESH_FETCH_MIN;
    // Garmin was asked a moment ago and its newest watch data is old: say so now rather than fetching the same thing again.
    if (!needSync && fresh && syncStale(DATA)) { needSync = true; return setStatus(syncMessage(DATA), "action", 0); }
    if (!r?.token) return setStatus("Already up to date. New data arrives every 3 hours.", "", 6000);
    // After a "sync your watch" message the next refresh goes straight to Garmin, however recent the last fetch was.
    if (!needSync && fresh) return setStatus("Already up to date - fetched from Garmin a few minutes ago.", "", 6000);

    // Start the update, unless one is already running.
    const started = Date.now();
    const running = await latestRun(r);
    if (!running || running.status === "completed") await github(r, `workflows/${r.workflow}/dispatches`, { method: "POST", body: JSON.stringify({ ref: r.ref }) });

    let polls = 0;
    while (Date.now() - started < 8 * 60000) {
      const s = Math.round((Date.now() - started) / 1000);
      setStatus(`Getting new data from Garmin… ${Math.floor(s / 60)}:${pad2(s % 60)} (usually 2-3 min)`);
      await sleepMs(5000);
      if (await reloadData()) return finishUpdate();
      if (++polls % 3 === 0) { // check the run itself every 15 s so a failure is reported right away
        const run = await latestRun(r);
        if (run && run.status === "completed" && run.conclusion !== "success" && new Date(run.created_at) > started - 60000)
          throw new Error("The update failed - open GitHub Actions to see why.");
      }
    }
    throw new Error("The update is taking longer than usual - try again in a few minutes.");
  } catch (err) {
    if (err.name === "OperationError") { store.del(PASS_KEY); return showLock("Passphrase changed - enter the new one."); }
    setStatus(err.message, "error", 15000);
  } finally {
    sync.refreshing = false;
    btn.classList.remove("busy"); btn.removeAttribute("aria-busy");
  }
}

export function bindRefresh() {
  $("#refresh-btn").addEventListener("click", refresh);

  // The installed iPhone app resumes where it was left, so quietly check for new data when it comes back.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForUpdate();
    if (document.visibilityState === "visible" && DATA) calendarSyncSoon("open");
    if (document.visibilityState === "visible" && DATA && !sync.refreshing && Date.now() - sync.lastCheck > 5 * 60000)
      reloadData().catch(() => {});
  });
  setInterval(() => { if (document.visibilityState === "visible") checkForUpdate(); }, 30 * 60000);
}
