// Today tab model: readings, verdict, tracks, trend, week, workouts, plan. Pure logic on the synthetic summary fixture and hand-built edge cases.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TODAY, fixture, useData } from "./helpers.mjs";
import { bandText, hasReadings, rangeStatus, readings, statusLevel, todaysPlan, trackPosition, trendSeries, verdictView, weekIsEmpty, weekRows, workoutRow, workoutsFor, TRACK } from "../src/tabs/today/model.js";

const SUM = JSON.parse(readFileSync(fileURLToPath(new URL("./fixtures/today-summary.json", import.meta.url)), "utf8"));
const rec = () => structuredClone(SUM.recovery);

describe("trackPosition", () => {
  test("band edges sit at the fixed track positions, a reading in the middle is in the middle", () => {
    assert.equal(trackPosition(44, 44, 66), TRACK.from);
    assert.equal(trackPosition(66, 44, 66), TRACK.to);
    assert.equal(trackPosition(55, 44, 66), 50);
  });
  test("far outside the range clamps to the ends; missing input gives null", () => {
    assert.equal(trackPosition(1000, 44, 66), 97);
    assert.equal(trackPosition(-5, 44, 66), 3);
    assert.equal(trackPosition(null, 44, 66), null);
    assert.equal(trackPosition(50, 66, 44), null);
    assert.equal(trackPosition(50, 44, undefined), null);
  });
});

describe("status words and colours", () => {
  test("green inside the range, amber on the unfavourable side, grey otherwise", () => {
    assert.equal(statusLevel("hrv", "below range"), "warning");
    assert.equal(statusLevel("hrv", "above range"), "");
    assert.equal(statusLevel("rhr", "above range"), "warning");
    assert.equal(statusLevel("rhr", "below range"), "");
    assert.equal(statusLevel("sleep", "in range"), "good");
    assert.equal(statusLevel("load", "heavy"), "warning");
    assert.equal(statusLevel("load", "light"), "");
    assert.equal(statusLevel("load", "usual"), "good");
    assert.equal(statusLevel("hrv", null), "");
  });
  test("rangeStatus", () => {
    assert.equal(rangeStatus(40, 44, 66), "below range");
    assert.equal(rangeStatus(70, 44, 66), "above range");
    assert.equal(rangeStatus(50, 44, 66), "in range");
    assert.equal(rangeStatus(50, null, 66), null);
  });
});

describe("readings on the fixture day", () => {
  const r = readings(rec());
  test("four readings in the agreed order", () => assert.deepEqual(r.map((x) => x.kind), ["hrv", "rhr", "sleep", "load"]));
  test("HRV shows the 3-night average, last night and the range as text", () => {
    assert.equal(r[0].label, "HRV, 3-night average");
    assert.equal(r[0].value, "55.7");
    assert.equal(r[0].unit, "ms");
    assert.equal(r[0].status, "In range");
    assert.deepEqual(r[0].lines, ["Last night 56 ms", "Your range 44 to 66 ms"]);
    assert.ok(r[0].track.pct > TRACK.from && r[0].track.pct < TRACK.to);
  });
  test("resting HR uses one decimal in the range when the band is not whole", () => {
    assert.equal(r[1].value, "53");
    assert.deepEqual(r[1].lines, ["Your range 50.1 to 53.1 bpm"]);
  });
  test("sleep: hours, score and need", () => {
    assert.equal(r[2].value, "7h 46m");
    assert.equal(r[2].lines[0], "Score 78, fair");
    assert.match(r[2].lines[1], /^Need 8h 00m, you slept 97% of it$/);
  });
  test("load: ratio against the usual band", () => {
    assert.equal(r[3].value, "1.09");
    assert.equal(r[3].status, "Usual");
    assert.match(r[3].lines[0], /Usual range 0\.7 to 1\.2/);
  });
  test("no text says NaN or undefined", () => assert.doesNotMatch(JSON.stringify(r), /NaN|undefined/));
});

describe("readings degrade", () => {
  test("null recovery gives no readings", () => { assert.deepEqual(readings(null), []); assert.equal(hasReadings(null), false); });
  test("all parts null: dashes and plain reasons, no tracks, no throw", () => {
    const r = readings({ hrv: null, resting_hr: null, sleep: null, load: null });
    assert.equal(r.length, 4);
    for (const x of r) { assert.equal(x.value, "–"); assert.equal(x.track, null); assert.equal(x.status, null); assert.ok(x.lines.length >= 1); }
    assert.equal(hasReadings({ hrv: null, resting_hr: null, sleep: null, load: null }), false);
  });
  test("last night only (one night): labelled as last night, judged against the range locally", () => {
    const x = rec(); x.hrv = { last_night: 40, avg_3night: null, baseline_low: 44, baseline_high: 66, status: null };
    const h = readings(x)[0];
    assert.equal(h.label, "HRV, last night");
    assert.equal(h.status, "Below range");
    assert.equal(h.level, "warning");
  });
  test("short history: reading without a range says so", () => {
    const x = rec(); x.resting_hr = { today: 53, baseline_low: null, baseline_high: null, status: null };
    const h = readings(x)[1];
    assert.equal(h.status, null);
    assert.equal(h.track, null);
    assert.match(h.lines[0], /No range yet/);
  });
  test("sleep with a score but no duration still counts as a reading", () => {
    const x = rec(); x.sleep = { score: 70, quality: null, duration_s: null, need_s: null, status: null };
    assert.equal(hasReadings({ sleep: x.sleep }), true);
    assert.equal(readings(x)[2].value, "–");
  });
});

describe("verdictView", () => {
  test("the three levels, one word each", () => {
    assert.deepEqual(["go", "steady", "easy"].map((level) => verdictView({ verdict: { level, text: "t" } }).word), ["Go", "Steady", "Easy"]);
  });
  test("carries the readiness score for the ring, or null", () => {
    assert.equal(verdictView(rec()).score, 76);
    assert.equal(verdictView({ verdict: { level: "go", text: "t" } }).score, null);
    assert.equal(verdictView({ verdict: { level: "easy", text: "t" }, readiness: { score: 0, level: "easy" } }).score, 0);
    assert.equal(verdictView({ verdict: { level: "unknown" }, readiness: { score: null } }).score, null);
  });
  test("keeps the data layer's sentence", () => assert.equal(verdictView(rec()).text, "Recovery looks normal. Train as planned."));
  test("unknown, missing or odd levels become a calm not-enough-data hero", () => {
    for (const r of [null, {}, { verdict: null }, { verdict: { level: "unknown", text: "Not enough recovery data yet." } }, { verdict: { level: "banana" } }]) {
      const v = verdictView(r);
      assert.equal(v.level, "unknown");
      assert.equal(v.word, "Not enough data");
      assert.ok(v.text.length > 0);
    }
  });
});

describe("trendSeries", () => {
  test("14 days up to the selected day, oldest first", () => {
    const t = trendSeries(SUM.recovery_days, TODAY);
    assert.equal(t.dates.length, 14);
    assert.equal(t.dates.at(-1), TODAY);
    assert.ok(t.dates[0] < t.dates[1]);
    assert.equal(t.hrv.values.length, 14);
    assert.ok(t.hrv.count >= 2 && t.rhr.count >= 2);
  });
  test("an earlier day ends the window there", () => {
    const t = trendSeries(SUM.recovery_days, "2026-11-20");
    assert.equal(t.dates.at(-1), "2026-11-20");
  });
  test("missing values become null (gaps), never NaN; empty input gives empty series", () => {
    const days = [{ date: "2026-12-01", hrv: { last_night: null }, resting_hr: { today: 50 } }, { date: "2026-12-02", hrv: null, resting_hr: null }];
    const t = trendSeries(days, "2026-12-02");
    assert.deepEqual(t.hrv.values, [null, null]);
    assert.deepEqual(t.rhr.values, [50, null]);
    assert.equal(t.hrv.count, 0);
    assert.deepEqual(trendSeries(null, null).dates, []);
    assert.equal(trendSeries([], null).hrv.count, 0);
  });
  test("bandText uses the newest day that has a band", () => {
    assert.equal(bandText({ lo: [40, null], hi: [60, null] }, "ms"), "Your range 40 to 60 ms");
    assert.equal(bandText({ lo: [null], hi: [null] }, "ms"), "");
  });
});

describe("weekRows", () => {
  test("three rows, this week against last week", () => {
    const rows = weekRows(SUM.activities);
    assert.deepEqual(rows.map((x) => x.label), ["Workouts", "Time", "Training load"]);
    assert.equal(rows[0].now, "4");
    assert.equal(rows[0].before, "8");
    assert.equal(rows[1].now, "4h 39m");
  });
  test("null or partial blocks", () => {
    assert.equal(weekRows(null), null);
    assert.equal(weekRows({}), null);
    assert.equal(weekRows({ this_week: { workouts: 1, seconds: 60, load: 3 } })[0].before, "–");
    assert.equal(weekIsEmpty(SUM.activities), false);
    assert.equal(weekIsEmpty({ this_week: { workouts: 0 }, last_week: { workouts: 0 } }), true);
    assert.equal(weekIsEmpty(null), true);
  });
});

describe("workouts", () => {
  const acts = [
    { activityId: 1, activityName: "Swim", type: "lap_swimming", startTimeLocal: "2026-12-01 18:00:00", duration: 3000, elapsedDuration: 3600, distance: 2000, averageHR: 120 },
    { activityId: 2, activityName: "Lift", type: "strength_training", startTimeLocal: "2026-12-02 07:00:00", duration: 3600 },
    { activityId: 3, activityName: "Run", type: "running", startTimeLocal: "2026-11-30 07:00:00", duration: 1800, distance: 5000 },
  ];
  test("same-day workouts, or the newest earlier one on a rest day (any list order)", () => {
    assert.deepEqual(workoutsFor(acts, "2026-12-02").today.map((a) => a.activityId), [2]);
    assert.equal(workoutsFor(acts, "2026-12-02").latest, null);
    const rest = workoutsFor(acts, "2026-12-03");
    assert.deepEqual(rest.today, []);
    assert.equal(rest.latest.activityId, 2);
    assert.equal(workoutsFor(acts, "2026-11-01").latest, null);
    assert.deepEqual(workoutsFor(null, "2026-12-02"), { today: [], latest: null });
  });
  test("row text: time and distance, then pace and heart rate from the stats", () => {
    useData(fixture());
    const r = workoutRow(acts[0], { 1: { swim_pace_100m_s: 120.3 } });
    assert.equal(r.name, "Swim");
    assert.equal(r.meta, "1h 00m, 2.00\u00a0km");
    assert.equal(r.detail, "Pace 2:00 /100 m, Average heart rate 120 bpm");
    const run = workoutRow(acts[2], { 3: { pace_s_per_km: 360 } });
    assert.equal(run.detail, "Pace 6:00 /km");
  });
  test("a workout with almost nothing in it still gives a row", () => {
    const r = workoutRow({ startTimeLocal: "2026-12-02 07:00:00", type: "walking" }, undefined, { withDate: true });
    assert.equal(r.name, "Walking");
    assert.equal(r.date, "2026-12-02");
    assert.equal(r.meta, "");
  });
});

describe("todaysPlan", () => {
  test("lists today's sessions and a line that follows the verdict", () => {
    useData(fixture());
    const p = todaysPlan(TODAY, "go");
    assert.ok(p && Array.isArray(p.items));
    for (const it of p.items) assert.ok(it.title && typeof it.minutes === "number");
    if (p.items.length) assert.match(p.line, /Good to go|Today's sessions are done/);
    assert.match(todaysPlan(TODAY, "unknown").line, /^$|Rest day|done/);
  });
  test("never throws: broken data hides the card", () => {
    useData({ days: null, activities: null });
    assert.equal(todaysPlan(TODAY, "go"), null);
  });
});
