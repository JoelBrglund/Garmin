// The two status lines under the title: the refresh progress/result line and "Updated ... ago".

import { DATA } from "./state.js";
import { h, setHtml } from "./html.js";
import { $ } from "./ui.js";
import { ago } from "./util.js";

let statusTimer = null;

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
  setHtml($("#updated"), h`Updated ${ago(DATA.generatedAt)}${age > 8 ? h` <span class="stale">· not updating - check GitHub Actions</span>` : ""}`);
}
