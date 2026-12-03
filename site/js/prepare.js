// Getting freshly decrypted data ready for drawing: demo lifting data (#demo-hevy only), Hevy links, day lookup and
// the initially selected day/night.

import { linkHevy } from "./hevy.js";
import { byDate, DATA, state } from "./state.js";
import { $ } from "./ui.js";
import { hasDayData, localToday } from "./util.js";

let demoMaker = null;
// Preview of the Strength features with made-up lifts, for when Hevy isn't connected (open the site with #demo-hevy).
export async function loadDemoScript() {
  if (location.hash !== "#demo-hevy" || demoMaker) return;
  try { demoMaker = (await import("../demo-hevy.js")).makeDemoHevy; } catch { /* preview only: carry on without it */ }
}

function applyDemo() {
  if (location.hash === "#demo-hevy" && !DATA.hevy && demoMaker) { DATA.hevy = demoMaker(DATA); DATA.demo = true; }
}

export function prepare() {
  applyDemo();
  linkHevy();
  $("[data-tab=strength]").hidden = !DATA.hevy;
  byDate.clear();
  DATA.days.forEach((d) => byDate.set(d.date, d));
  const todayStr = localToday();
  const dates = DATA.days.filter(hasDayData).map((d) => d.date);
  if (!state.day || !dates.includes(state.day)) state.day = dates.includes(todayStr) ? todayStr : dates[dates.length - 1];
  const nights = DATA.days.filter((d) => d.sleep).map((d) => d.date);
  if (!state.night || !nights.includes(state.night)) state.night = nights[nights.length - 1] || null;
}
