// Keeping the installed app current: service worker registration and the "new version available" reload.
// (sw.js changes with every release because its cache name is a hash of the build, so asking the browser to update
// it is how a new version is noticed.)
import { refreshing, sheet } from "../state/store.js";

let swReg = null, hadController = false, reloadingForUpdate = false;

/** Ask the browser whether a newer version of the app exists. */
export function checkForUpdate() { if (swReg) swReg.update().catch(() => {}); }

function reloadWhenIdle() {
  if (reloadingForUpdate) return;
  if (refreshing.value || sheet.value) return void setTimeout(reloadWhenIdle, 2000); // don't interrupt what you're doing
  reloadingForUpdate = true;
  location.reload();
}

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
  hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js").then((r) => { swReg = r; }).catch(() => {});
  // A new version took over: reload so the page runs it. (The first takeover on a first-ever visit is normal.)
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController) reloadWhenIdle(); hadController = true; });
}
