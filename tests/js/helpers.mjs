// Shared test setup: loads the synthetic fixture (tests/js/fixtures/data.json, made by tools/ui/make_fixture.py),
// freezes the clock to the fixture's "today" (Wed 2 Dec 2026, 09:30 UTC) and gives the code a tiny in-memory localStorage.
// The app modules read their data from state.js, so a test only needs useData(...) before calling them.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setData } from "../../site/js/state.js";
import { linkHevy } from "../../site/js/hevy.js";

export const TODAY = "2026-12-02";
const NOW = Date.parse("2026-12-02T09:30:00Z");
const RealDate = Date;

export function freezeClock(ms = NOW) {
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(ms); }
    static now() { return ms; }
  }
  globalThis.Date = FakeDate;
}
export const unfreezeClock = () => { globalThis.Date = RealDate; };
freezeClock();

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
  clear: () => mem.clear(),
};
export const clearStorage = () => mem.clear();

const RAW = readFileSync(fileURLToPath(new URL("./fixtures/data.json", import.meta.url)), "utf8");
// A fresh deep copy each time, so a test can edit it freely.
export const fixture = () => JSON.parse(RAW);

// Loads data as the app does after decrypting (prepare() links Hevy workouts to Garmin sessions).
export function useData(data = fixture()) {
  setData(data);
  linkHevy();
  clearStorage();
  return data;
}

// A small hand-built dataset for edge cases. Days run ending at TODAY; every field is optional.
export function tinyData(over = {}) {
  return { timezone: "Europe/Stockholm", units: "metric", timeFormat: "24", days: [], activities: [], hrZones: [], ...over };
}
export function makeDays(n, fn = () => ({}), end = TODAY) {
  const e = Date.parse(`${end}T00:00:00Z`);
  return [...Array(n)].map((_, i) => ({ date: new RealDate(e - (n - 1 - i) * 86400000).toISOString().slice(0, 10), ...fn(i) }));
}

// ---- scenario builders shared by the analysis and schedule tests -------------------------------------------------
const addD = (d, n) => new RealDate(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export { addD as dayPlus };

// A cardio activity `age` days before `end`, with the fields the calculations read.
export function act(age, over = {}, end = TODAY) {
  const date = addD(end, -age);
  return { activityId: Math.random(), activityName: "Test", type: "walking", startTimeLocal: `${date} 17:00:00`, startTimeGMT: `${date} 16:00:00`,
    beginTimestamp: Date.parse(`${date}T16:00:00Z`), duration: 1800, activityTrainingLoad: 50, ...over };
}

// 60 days of steady recovery data plus cardio loads per week (week 0 = the last 7 days). Two workouts per week.
// rhr/hrv = [last 2 weeks / last week, before that]. Everything else is constant so the result is easy to reason about.
export function scenario({ loads = [100, 100, 100, 100], rhr = [50, 50], hrv = [50, 50], days = 60, hrvExtra = {} } = {}) {
  const d = makeDays(days, (i) => {
    const age = days - 1 - i;
    return { rhr: age < 14 ? rhr[0] : rhr[1], hrv: { avg: age < 7 ? hrv[0] : hrv[1], ...hrvExtra }, sleep: { score: 80 } };
  });
  const activities = [];
  loads.forEach((w, k) => { activities.push(act(1 + 7 * k, { activityTrainingLoad: w / 2 }), act(3 + 7 * k, { activityTrainingLoad: w / 2 })); });
  return tinyData({ days: d, activities });
}
