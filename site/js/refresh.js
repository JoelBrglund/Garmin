/* ---------- Refreshing ----------
   The refresh button first reloads the copy on the website. If that has nothing new, it asks
   GitHub to run the update workflow now (using the key stored inside the encrypted data) and
   waits for the new data, usually under a minute. While it waits it looks at data.enc on the "data" branch
   (see branch.js), which is updated right after the fetch; the website copy is the fallback. */

import { calendarSyncSoon } from "../calendar-sync.js";
import { FRESH_FETCH_MIN, PASS_KEY, SYNC_STALE_MIN } from "./config.js";
import { createBranchReader, pollUntil } from "./branch.js";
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

function syncMessage(d, updated = false) {
  const mins = Math.max(1, Math.round((Date.now() - d.lastSync) / 60000));
  const age = mins >= 60 ? `${Math.floor(mins / 60)} h ${pad2(mins % 60)} min` : `${mins} min`;
  return `${updated ? "Updated, but your" : "Your"} watch last sent data to Garmin at ${whenText(d.lastSync)} (${age} ago). Open the Garmin Connect app to sync it, then press refresh again.`;
}

// Called when new data has arrived: confirm, or ask for a watch sync if the watch is behind.
function finishUpdate() {
  if (syncStale(DATA)) { needSync = true; return setStatus(syncMessage(DATA, true), "action", 0); }
  needSync = false;
  return setStatus("Updated with the latest data.", "", 5000);
}

const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
const minutesSince = (iso) => (Date.now() - new Date(iso)) / 60000;

// Where the newest data.enc is read from: the data branch through the GitHub API when there is a key and the branch
// works, otherwise the website copy. A branch that is missing or erroring is skipped until the next refresh press.
let reader = null, readerKey = null, branchDown = false;
function branchReader() {
  const r = DATA?.refresh;
  if (!r?.token || !r.repo || branchDown) return null;
  const key = `${r.repo}|${r.token}`;
  if (key !== readerKey) { reader = createBranchReader(r); readerKey = key; }
  return reader;
}

// Reloads data.enc. Redraws only if it is newer, so scroll position and open details are kept otherwise.
// An unchanged branch file (HTTP 304) is never decrypted.
async function reloadData() {
  let blob, tag, rd = branchReader();
  if (rd) {
    const res = await rd.poll();
    if (res.state === "unchanged") { sync.lastCheck = Date.now(); showUpdated(); return false; }
    if (res.state === "new") { blob = res.blob; tag = res.etag; } else branchDown = true;
  }
  if (!blob) { rd = null; blob = await loadBlob(); }
  const fresh = await decrypt(blob, PASS);
  rd?.remember(tag);
  sync.lastCheck = Date.now();
  if (!(new Date(fresh.generatedAt) > new Date(DATA.generatedAt))) { showUpdated(); return false; } // nothing newer: keep the data (and its Hevy links) as is
  setData(fresh); prepare(); render();
  return true;
}

async function github(r, path, options = {}) {
  let res;
  try {
    res = await fetch(`https://api.github.com/repos/${r.repo}/actions/${path}`, { ...options, cache: "no-store",
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${r.token}`, "X-GitHub-Api-Version": "2022-11-28" } });
  } catch { throw new Error("Couldn't reach GitHub. Check your internet connection."); }
  if (res.status === 401) throw new Error("The refresh key has expired or is wrong. Create a new GitHub token and save it as the DASHBOARD_REFRESH_TOKEN secret (steps in CLAUDE.md).");
  if (res.status === 403 || res.status === 404) throw new Error("The refresh key can't start updates. Give the token the permission Actions: Read and write.");
  if (!res.ok) throw new Error(`GitHub rejected the request (HTTP ${res.status}). Try again in a few minutes.`);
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
    if (!navigator.onLine) return setStatus("You're offline. Showing the last saved data.", "", 6000);
    branchDown = false;
    setStatus("Checking for new data…");
    if (await reloadData()) return finishUpdate();
    const r = DATA.refresh;
    const fresh = minutesSince(DATA.generatedAt) < FRESH_FETCH_MIN;
    // Garmin was asked a moment ago and its newest watch data is old: say so now rather than fetching the same thing again.
    if (!needSync && fresh && syncStale(DATA)) { needSync = true; return setStatus(syncMessage(DATA), "action", 0); }
    if (!r?.token) return setStatus("Already up to date. New data arrives every 3 hours.", "", 6000);
    // After a "sync your watch" message the next refresh goes straight to Garmin, however recent the last fetch was.
    if (!needSync && fresh) return setStatus("Already up to date. Garmin was checked a few minutes ago.", "", 6000);

    // Start the update, unless one is already running.
    const started = Date.now();
    const running = await latestRun(r);
    if (!running || running.status === "completed") await github(r, `workflows/${r.workflow}/dispatches`, { method: "POST", body: JSON.stringify({ ref: r.ref }) });

    const ok = await pollUntil({
      timeout: 8 * 60000,
      sleep: sleepMs,
      tick: (ms) => { const s = Math.round(ms / 1000); setStatus(`Getting new data from Garmin… ${Math.floor(s / 60)}:${pad2(s % 60)}. This usually takes under a minute.`); },
      check: reloadData,
      periodic: async () => { // check the run itself so a failure is reported right away
        const run = await latestRun(r);
        if (run && run.status === "completed" && run.conclusion !== "success" && new Date(run.created_at) > started - 60000)
          throw new Error("The update failed. Open GitHub Actions to see why.");
      },
    });
    if (ok) return finishUpdate();
    throw new Error("The update is taking longer than usual. Try again in a few minutes.");
  } catch (err) {
    if (err.name === "OperationError") { store.del(PASS_KEY); return showLock("The passphrase has changed. Enter the new one."); }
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
