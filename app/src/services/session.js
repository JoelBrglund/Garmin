// Unlocking and locking: fetch data.enc, decrypt it with the passphrase, remember the passphrase if asked.
import { batch } from "@preact/signals";
import { calendarSyncSoon } from "../lib/calendar-sync.js";
import { PASS_KEY } from "../lib/config.js";
import { decrypt, loadBlob } from "../lib/crypto.js";
import { store } from "../lib/util.js";
import { lockMessage, phase, setData, setStatus, sheet, sync } from "../state/store.js";

export async function unlock(passphrase, remember) {
  const blob = await loadBlob();
  let d;
  try { d = await decrypt(blob, passphrase); }
  catch (e) {
    if (e.name === "OperationError") throw new Error("Wrong passphrase. Check it and try again.");
    throw e;
  }
  sync.lastCheck = Date.now();
  if (remember) store.set(PASS_KEY, passphrase);
  batch(() => { setData(d, passphrase); lockMessage.value = ""; phase.value = "ready"; });
  calendarSyncSoon("open");
}

export function showLock(message = "") {
  batch(() => { setData(null); setStatus(""); sheet.value = null; lockMessage.value = message; phase.value = "locked"; });
}

export function lock() { store.del(PASS_KEY); showLock(); }

/** First thing on page load: unlock with the remembered passphrase, or show the lock screen. */
export async function start() {
  const pass = store.get(PASS_KEY);
  if (!pass) return showLock();
  try { await unlock(pass, true); }
  catch (err) {
    if (err.message.startsWith("Wrong passphrase")) { store.del(PASS_KEY); showLock("Passphrase changed - enter the new one."); }
    else showLock(err.message);
  }
}
