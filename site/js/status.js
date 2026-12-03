// The two status lines under the title: the refresh progress/result line and "Updated ... ago".

import { DATA } from "./state.js";
import { h, setHtml } from "./html.js";
import { $ } from "./ui.js";
import { dataIssue } from "./today-copy.js";
import { ago } from "./util.js";

let statusTimer = null;
let noteOpen = false;
let bound = false;

export function setStatus(text, kind = "", clearAfter = 0) {
  clearTimeout(statusTimer);
  const el = $("#refresh-status");
  el.textContent = text;
  el.className = `small ${kind === "error" ? "error" : kind === "action" ? "action" : "muted"}`;
  el.hidden = !text;
  if (clearAfter) statusTimer = setTimeout(() => setStatus(""), clearAfter);
}

export function showUpdated() {
  const age = (Date.now() - new Date(DATA.generatedAt)) / 3600000;
  const issue = dataIssue(DATA.errors);
  if (!issue) noteOpen = false;
  setHtml($("#updated"), h`Updated ${ago(DATA.generatedAt)}${age > 8 ? h` <span class="stale">· not updating - check GitHub Actions</span>` : ""}${issue
    ? h` <button class="data-chip" type="button" aria-expanded="${noteOpen}" aria-controls="data-note">${issue.chip}</button>` : ""}`);
  const note = $("#data-note");
  note.textContent = issue && noteOpen ? issue.message : "";
  note.hidden = !(issue && noteOpen);
  if (!bound) { // one listener on the line: its content is rebuilt on every draw
    bound = true;
    $("#updated").addEventListener("click", (e) => { if (e.target.closest(".data-chip")) { noteOpen = !noteOpen; showUpdated(); const again = $(".data-chip"); if (again) again.focus({ preventScroll: true }); } });
  }
}
