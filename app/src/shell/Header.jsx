// The top of the colour field: the tab's title and one line about it (tabs/head.js), "Updated ... ago" (with the data-problem chip),
// the refresh status line and the refresh and lock buttons. The tab's name stays in the h1 for screen readers.
import { useState } from "preact/hooks";
import { Button, IconButton } from "../components/Button.jsx";
import { closeSheet, openSheet } from "../components/Sheet.jsx";
import { ago } from "../lib/util.js";
import { dataIssue } from "../lib/today-copy.js";
import { refresh } from "../services/refresh.js";
import { lock } from "../services/session.js";
import { clock, data, refreshing, status, TABS, tab } from "../state/store.js";
import s from "./Header.module.css";

function LockBody() {
  return (
    <>
      <p>You need the passphrase to open the app again.</p>
      <div class={s.ask}>
        <Button onClick={() => { closeSheet(); lock(); }}>Lock and forget passphrase</Button>
        <Button onClick={closeSheet}>Cancel</Button>
      </div>
    </>
  );
}
const askLock = () => openSheet("Lock the app?", () => <LockBody />);

export function Header({ title, sub }) {
  const d = data.value;
  clock.value; // re-render every minute so "5 min ago" moves on
  const [noteOpen, setNoteOpen] = useState(false);
  const issue = dataIssue(d.errors);
  const stale = (Date.now() - new Date(d.generatedAt)) / 3600000 > 8;
  const st = status.value;
  return (
      <header class={`on-field ${s.topbar}`}>
        <div class={s.titles}>
          <h1><span id="view-title" class="sr-only">{TABS.find((t) => t.id === tab.value).label}</span> <span id="view-head">{title}</span></h1>
          <p id="updated" class={s.line}>
            {sub && `${sub}. `}Updated {ago(d.generatedAt)}
            {stale && <>. <span class={s.stale}>Not updating. Check GitHub Actions.</span></>}
            {issue && <> <button type="button" class={s.chip} aria-expanded={noteOpen} aria-controls="data-note" onClick={() => setNoteOpen(!noteOpen)}>{issue.chip}</button></>}
          </p>
          <p id="refresh-status" class={`${s.line} ${st.kind === "error" ? "error" : st.kind === "action" ? s.action : ""}`} role="status" aria-live="polite" hidden={!st.text}>{st.text}</p>
        </div>
        <div class={s.actions}>
          <IconButton label="Refresh data" id="refresh-btn" busy={refreshing.value} onClick={refresh}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path class="s" d="M20.2 12a8.2 8.2 0 1 1-2.6-6M20.2 3.8v4.6a.6.6 0 0 1-.6.6H15" /></svg>
          </IconButton>
          <IconButton label="Lock" id="lock-btn" title="Lock and forget passphrase" onClick={askLock}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path class="s" d="M7.8 11V7.9a4.2 4.2 0 0 1 8.4 0V11" /><path d="M6.5 10.2h11A2 2 0 0 1 19.5 12.2v7.6a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-7.6a2 2 0 0 1 2-2zM12 14a1.5 1.5 0 0 0-.8 2.8V18.4a.8.8 0 0 0 1.6 0V16.8A1.5 1.5 0 0 0 12 14z" fill-rule="evenodd" /></svg>
          </IconButton>
        </div>
      <p id="data-note" class={s.note} role="status" aria-live="polite" hidden={!(issue && noteOpen)}>{issue && noteOpen ? issue.message : ""}</p>
      </header>
  );
}
