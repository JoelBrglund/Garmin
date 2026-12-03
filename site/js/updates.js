// Keeping the installed app current: service worker registration and the "new version available" reload.
// (sw.js changes with every release, so asking the browser to update it is how a new version is noticed.)

import { sync } from "./state.js";
import { $ } from "./ui.js";

let swReg = null, hadController = false, reloadingForUpdate = false;

// Ask the browser whether a newer version of the app exists (it compares sw.js, which changes with every release).
export function checkForUpdate() { if (swReg) swReg.update().catch(() => {}); }
function reloadWhenIdle() {
  if (reloadingForUpdate) return;
  if (sync.refreshing || !$("#sheet").hidden) return void setTimeout(reloadWhenIdle, 2000); // don't interrupt what you're doing
  reloadingForUpdate = true;
  location.reload();
}

export function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js").then((r) => { swReg = r; }).catch(() => {});
    // A new version took over: reload so the page runs it (the installed app otherwise keeps the old code in memory).
    // (The very first takeover on a first-ever visit is normal; any later one means a new version.)
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController) reloadWhenIdle(); hadController = true; });
  }
}
