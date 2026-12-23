// Test setup for the Schedule and Strength tabs: the synthetic fixture plus the parts of `summary` the planner and the
// strength view read (made by fetch/summarize.py from the same fixture; see fixtures/schedule-summary.json).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TODAY, fixture, useData as baseUse } from "./helpers.mjs";

export * from "./helpers.mjs";
const read = (n) => JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/${n}`, import.meta.url)), "utf8"));
export const summaryFixture = () => read("schedule-summary.json");

/** The fixture with its summary attached (the shape the app loads). */
export const fixtureWithSummary = () => ({ ...fixture(), summary: summaryFixture() });
/** Loads the fixture with its summary. */
export const useFixture = () => baseUse(fixtureWithSummary());

/** The same, with no climb recorded by the watch: climbs are planned, missed or ticked by hand. */
export const useNoClimbs = () => { const d = fixtureWithSummary(); return baseUse({ ...d, activities: d.activities.filter((a) => !/climb|bould/.test(a.type)) }); };

/** Sets the recovery verdict level of the as-of day (go, steady, easy, unknown) on loaded data. */
export function withLevel(data, level) {
  data.summary.recovery.verdict = { ...data.summary.recovery.verdict, level };
  return data;
}

// What fetch/summarize.py writes into summary.training for a dataset: cardio load (no lifting) of the last 7 days against the
// weekly average of the last 28, as of the newest day. Used for the small hand-built `scenario()` datasets of the tests.
const addD = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export function withTraining(data, key = "maintaining", asOf = TODAY) {
  const sum = (lo, hi) => data.activities.filter((a) => a.type !== "strength_training" && a.startTimeLocal.slice(0, 10) <= addD(asOf, -lo) && a.startTimeLocal.slice(0, 10) > addD(asOf, -hi))
    .reduce((s, a) => s + (a.activityTrainingLoad || 0), 0);
  const cardio_7d = Math.round(sum(0, 7) * 10) / 10, avg = Math.round((sum(0, 28) / 4) * 10) / 10;
  data.summary = { ...(data.summary || {}), as_of: asOf, training: { as_of: asOf, status: { key }, load: { ratio: avg > 0 ? Math.round((cardio_7d / avg) * 100) / 100 : null, cardio_7d, cardio_weekly_avg_28d: avg } } };
  return data;
}
/** Hand-built dataset plus a summary with a verdict level and the training numbers. */
export function withSummary(data, { level = "go", key = "maintaining", asOf = TODAY } = {}) {
  withTraining(data, key, asOf);
  data.summary.recovery = { date: asOf, verdict: { rule: "normal", level, text: "" } };
  return data;
}
export const useWith = (data, opts) => baseUse(withSummary(data, opts));
