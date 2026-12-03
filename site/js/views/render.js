// Drawing the whole page: title, notices, the active tab's view; and the tab buttons.

import { DATA, state } from "../state.js";
import { showUpdated } from "../status.js";
import { h, setHtml } from "../html.js";
import { $, render } from "../ui.js";
import { fmtDay, latestDate, localToday, relDay } from "../util.js";
import { renderActivities } from "./activities.js";
import { renderTrends } from "./fitness.js";
import { renderSchedule } from "./schedule.js";
import { renderSleep } from "./sleep.js";
import { renderStrength } from "./strength.js";
import { renderToday } from "./today.js";

const TITLES = { today: "Today", sleep: "Sleep", activities: "Activities", schedule: "Schedule", trends: "Fitness", strength: "Strength" };

export function renderApp() {
  $("#tooltip").hidden = true;
  if (state.tab === "strength" && !DATA.hevy) state.tab = "today";
  document.querySelectorAll(".tabbar button").forEach((b) => { const on = b.dataset.tab === state.tab; b.classList.toggle("active", on); if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  $("#view-title").textContent = TITLES[state.tab];
  showUpdated();
  setHtml($("#warnings"), h`${
    state.tab === "today" && latestDate() < localToday() ? h`<div class="banner">Garmin has no data for today yet, so this shows ${relDay(latestDate()) === "Yesterday" ? "yesterday" : fmtDay(latestDate())}'s data. Open the Garmin Connect app on your phone to sync your watch, then press refresh.</div>` : ""}${
    DATA.demo ? h`<div class="banner">Preview: the lifting data is made up to show how Hevy looks. Your Garmin data is real.</div>` : ""}`);
  const view = $("#view");
  view.replaceChildren();
  view.dataset.tab = state.tab;
  ({ today: renderToday, sleep: renderSleep, activities: renderActivities, schedule: renderSchedule, trends: renderTrends, strength: renderStrength })[state.tab](view);
  window.scrollTo(0, 0);
}

export function bindTabs() {
  document.querySelectorAll(".tabbar button").forEach((b) => b.addEventListener("click", () => { state.tab = b.dataset.tab; render(); }));
}
