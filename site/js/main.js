// Start-up: wires the modules together in the order the page needs, then opens the lock screen or unlocks with the
// remembered passphrase.
async function start() {
  registerServiceWorker();
  const pass = store.get(PASS_KEY);
  if (!pass) return showLock();
  try { await unlock(pass, true); }
  catch (err) {
    if (err.message === "Wrong passphrase.") { store.del(PASS_KEY); showLock("Passphrase changed - enter the new one."); }
    else showLock(err.message);
  }
}

import { bindCharts } from "./charts.js";
import { PASS_KEY } from "./config.js";
import { bindLock, showLock, unlock } from "./lock.js";
import { bindRefresh } from "./refresh.js";
import { setRenderer } from "./ui.js";
import { registerServiceWorker } from "./updates.js";
import { store } from "./util.js";
import { bindActivities } from "./views/activities.js";
import { bindTabs, renderApp } from "./views/render.js";

export function startApp() {
  setRenderer(renderApp);
  bindLock();
  bindRefresh();
  start();
  bindCharts();
  bindActivities();
  bindTabs();
}
