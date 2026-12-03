// Writes tests/fixtures/golden_js.json: what the OLD browser code (site/js) computes on the synthetic fixture.
// tests/test_summarize_golden.py compares the Python port (fetch/summarize.py and friends) with this file.
// Not a test itself (the name has no ".test."), so `node --test tests/js/*.test.mjs` skips it.
//   node tests/js/make_golden.mjs        (rerun only if the fixture or the old JS changes)
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TODAY, useData } from "./helpers.mjs";
import { readiness, runEfficiency, trainingStatus, vo2Summary } from "../../site/js/analysis.js";
import { DATA } from "../../site/js/state.js";
import * as H from "../../site/js/hevy.js";
import { actDate, actTime, baseline, isStrength, latestDate, weekly } from "../../site/js/util.js";

useData();
const latest = latestDate();
const addD = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const days = [latest, addD(latest, -20), addD(latest, -45)];
const slim = (s) => ({ ...s, all: s.all.map(({ tip, ...p }) => p), pts: undefined });

const out = { today: TODAY, latest, days: {}, hevy: {} };
for (const day of days) {
  const ts = trainingStatus(day);
  out.days[day] = {
    vo2Run: slim(vo2Summary("run", day)),
    vo2Swim: slim(vo2Summary("swim", day)),
    runEfficiency: (({ all, ...rest }) => ({ ...rest, all: all.map(({ tip, ...p }) => p) }))(runEfficiency(day)),
    trainingStatus: ts,
    gymStatus: H.gymStatus(day),
    freshness: H.freshness(day),
    readiness: readiness(day),
    rhrBaseline30: baseline((d) => d.rhr, day, 30),
  };
}
const hv = DATA.hevy;
out.hevy = {
  links: DATA.activities.filter((a) => a.hevy).map((a) => [a.activityId, a.hevy.id]),
  matched: hv.workouts.filter((w) => w.matched).map((w) => w.id),
  stats: Object.fromEntries(hv.workouts.map((w) => [w.id, { ...H.hevyStats(w), load: H.hevyLoad(w), date: H.hevyDate(w) }])),
  events: H.strengthEvents().map((e) => ({ date: e.date, load: e.load, activityId: e.a ? e.a.activityId : null, workoutId: e.w ? e.w.id : null })),
  loadEvents: H.loadEvents(),
  liftHistory: H.liftHistory(),
  prs: H.recentPRs(),
  swimLink: H.strengthSwimLink().map(({ fmt, ...s }) => s),
};
out.weekly = {
  load: weekly(DATA.activities, (a) => a.activityTrainingLoad, 53),
  seconds: weekly(DATA.activities, (a) => actTime(a), 53),
  distance: weekly(DATA.activities, (a) => a.distance, 53),
};
out.nonStrength = DATA.activities.filter((a) => !isStrength(a)).length;
writeFileSync(fileURLToPath(new URL("../fixtures/golden_js.json", import.meta.url)), JSON.stringify(out));
console.log("golden written for", days.join(", "));
