// The lock screen: the data stays encrypted until the passphrase is entered.
import { useEffect, useRef, useState } from "preact/hooks";
import { lockMessage } from "../state/store.js";
import { unlock } from "../services/session.js";
import s from "./Lock.module.css";

export function Lock() {
  const pass = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(lockMessage.value);
  useEffect(() => { setError(lockMessage.value); pass.current?.focus(); }, [lockMessage.value]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    const remember = e.currentTarget.elements.remember.checked;
    try { await unlock(pass.current.value, remember); }
    catch (err) { setError(err.message); setBusy(false); }
  }

  return (
    <main id="lock" class={`on-field ${s.lock}`}>
      <form class={s.card} onSubmit={submit} autocomplete="on">
        <img src="icons/icon-192.png" alt="" width="128" height="128" class={s.icon} />
        <h1>Garmin Dashboard</h1>
        <p>Enter your passphrase to see your data.</p>
        <input type="text" name="username" value="garmin-dashboard" autocomplete="username" hidden />
        <label class="sr-only" for="pass">Passphrase</label>
        <input id="pass" ref={pass} type="password" autocomplete="current-password" placeholder="Passphrase" required />
        <label class={s.check}><input id="remember" name="remember" type="checkbox" defaultChecked /> Remember on this device</label>
        <button type="submit" id="unlock-btn" class={s.submit} disabled={busy}>{busy ? "Unlocking…" : "Unlock"}</button>
        <p id="lock-error" class="error" role="alert">{error}</p>
      </form>
    </main>
  );
}
