// The lock screen: unlock with the passphrase (also used for the remembered one) and lock again.

import { calendarSyncSoon } from "../calendar-sync.js";
import { PASS_KEY } from "./config.js";
import { decrypt, loadBlob } from "./crypto.js";
import { loadDemoScript, prepare } from "./prepare.js";
import { setData, setPass, sync } from "./state.js";
import { setStatus } from "./status.js";
import { $, render } from "./ui.js";
import { store } from "./util.js";

export async function unlock(passphrase, remember) {
  const blob = await loadBlob();
  try {
    setData(await decrypt(blob, passphrase));
  } catch (e) {
    if (e.name === "OperationError") throw new Error("Wrong passphrase. Check it and try again.");
    throw e;
  }
  setPass(passphrase);
  sync.lastCheck = Date.now();
  if (remember) store.set(PASS_KEY, passphrase);
  await loadDemoScript();
  prepare();
  $("#lock").hidden = true;
  $("#app").hidden = false;
  render();
  calendarSyncSoon("open");
}

export function showLock(message = "") {
  setData(null); setPass(null);
  setStatus("");
  $("#app").hidden = true;
  $("#lock").hidden = false;
  $("#lock-error").textContent = message;
  $("#pass").value = "";
  $("#pass").focus();
}

export function bindLock() {
  $("#lock-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#unlock-btn");
    btn.disabled = true; btn.textContent = "Unlocking…"; $("#lock-error").textContent = "";
    try { await unlock($("#pass").value, $("#remember").checked); }
    catch (err) { $("#lock-error").textContent = err.message; }
    finally { btn.disabled = false; btn.textContent = "Unlock"; }
  });

  $("#lock-btn").addEventListener("click", () => { store.del(PASS_KEY); showLock(); });
}
