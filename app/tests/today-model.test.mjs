// Today tab model: readings, verdict, trend, week board, workouts, plan. Pure logic on the synthetic summary fixture and hand-built edge cases.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TODAY, fixture, useData } from "./helpers.mjs";
import { bandText, hasReadings, pickDay, rangeStatus, readings, statusLevel, splitVerdict, todayHead, todaysPlan, trendSeries, verdictView, weekBoard, weekLine, workoutRow, workoutsFor } from "../src/tabs/today/model.js";

import { buildSchedule, schedState } from "../src/lib/schedule.js";

const SUM = JSON.parse(readFileSync(fileURLToPath(new URL("./fixtures/today-summary.json", import.meta.url)), "utf8"));
const rec = () => structuredClone(SUM.recovery);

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
  test("four facts in the agreed order, value with unit, status in words", () => {
    assert.deepEqual(r.map((x) => [x.kind, x.value, x.status]), [["hrv", "55.7 ms", "In range"], ["rhr", "53 bpm", "In range"], ["sleep", "7h 46m", "Score 78"], ["load", "Usual", "Last few days"]]);
  });
  test("the spoken name says what the short label leaves out", () => assert.equal(r[0].name, "HRV, 3-night average, 55.7 ms, in range"));
  test("no text says NaN or undefined", () => assert.doesNotMatch(JSON.stringify(r), /NaN|undefined/));
});

describe("readings degrade", () => {
  const none = { hrv: null, resting_hr: null, sleep: null, load: null };
  test("null recovery gives no readings", () => { assert.deepEqual(readings(null), []); assert.equal(hasReadings(null), false); });
  test("all parts null: dashes and a plain reason, no throw", () => {
    for (const x of readings(none)) assert.deepEqual([x.value, x.status, x.level], ["–", "No reading", ""]);
    assert.equal(hasReadings(none), false);
  });
  test("last night only (one night): named as last night, judged against the range locally", () => {
    const x = rec(); x.hrv = { last_night: 40, avg_3night: null, baseline_low: 44, baseline_high: 66, status: null };
    const h = readings(x)[0];
    assert.equal(h.name, "HRV, last night, 40 ms, below range");
    assert.equal(h.level, "warning");
  });
  test("a reading without a range has no status word", () => {
    const x = rec(); x.resting_hr = { today: 53, baseline_low: null, baseline_high: null, status: null };
    assert.deepEqual([readings(x)[1].value, readings(x)[1].status], ["53 bpm", ""]);
  });
  test("sleep with a score but no duration still counts as a reading", () => {
    const x = rec(); x.sleep = { score: 70, quality: null, duration_s: null, need_s: null, status: null };
    assert.equal(hasReadings({ sleep: x.sleep }), true);
    assert.equal(readings(x)[2].value, "–");
  });
});

describe("the verdict sentence and the header", () => {
  test("the last sentence is the big one", () => {
    assert.deepEqual(splitVerdict("Recovery looks normal. Train as planned."), { say: "Train as planned.", why: "Recovery looks normal." });
    assert.deepEqual(splitVerdict("HRV is 40.5 ms. Rest."), { say: "Rest.", why: "HRV is 40.5 ms." });
    assert.deepEqual(splitVerdict("You slept poorly. Keep today controlled.", true), { say: "You slept poorly.", why: "" });
    assert.deepEqual(splitVerdict(null), { say: "", why: "" });
  });
  test("weekday, date and the verdict's colour; an unknown day falls back to the newest", () => {
    const d = { ...fixture(), summary: SUM };
    useData(d);
    assert.deepEqual(todayHead(d, null), { title: "Wednesday", sub: "2 December", field: verdictView(rec()).level });
    assert.equal(todayHead(d, "2026-12-01").sub, "Yesterday, 1 December");
    assert.equal(pickDay(d, "1999-01-01").viewDay, TODAY);
    assert.deepEqual(todayHead(null, null), { title: "Today", sub: "", field: "unknown" });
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
    assert.equal(bandText({ lo: [40, null], hi: [60, null] }, "ms"), "usual 40 to 60 ms");
    assert.equal(bandText({ lo: [null], hi: [null] }, "ms"), "");
  });
});

describe("weekBoard", () => {
  const lift = { type: "strength_training", activityName: "Lift", startTimeLocal: "2026-12-01 07:00:00", duration: 3600 };
  const item = (kind, over = {}) => ({ kind, minutes: 45, done: null, skipped: false, ...over });
  const plan = (items) => ({ days: [{ i: 0, date: TODAY, items }] });
  test("Monday to Sunday: workouts done, planned sessions from today on", () => {
    const w = weekBoard([lift], plan([item("bike"), item("swim", { skipped: true })]), TODAY);
    assert.deepEqual(w.map((d) => d.name), ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    assert.deepEqual(w.map((d) => d.total), [0, 60, 45, 0, 0, 0, 0]);
    assert.deepEqual([w[1].blocks[0].done, w[2].blocks[0].done, w[2].today], [true, false, true]);
    assert.match(w[1].label, /Strength training 60 minutes$/);
    assert.match(w[2].label, /45 minutes, planned$/);
    assert.match(w[0].label, /rest$/);
  });
  test("a climb ticked by hand counts as done; a recorded climb replaces the planned one", () => {
    const climb = item("climb", { done: { manual: true, minutes: 90 } });
    assert.deepEqual(weekBoard([], plan([climb]), TODAY)[2].blocks.map((b) => [b.minutes, b.done]), [[90, true]]);
    const act = { ...lift, type: "bouldering", startTimeLocal: `${TODAY} 07:00:00` };
    const seen = item("climb", { done: { minutes: 60, load: 40, name: "Bouldering" } });
    assert.deepEqual(weekBoard([act], plan([seen]), TODAY)[2].blocks.map((b) => [b.minutes, b.done]), [[60, true]]);
  });
  test("nothing at all gives null", () => { assert.equal(weekBoard([], null, TODAY), null); assert.equal(weekBoard(null, null, TODAY), null); });
  test("weekLine", () => { assert.equal(weekLine(SUM.activities), "4h 39m done, 8h 24m last week"); assert.equal(weekLine(null), ""); });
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
  test("row text: distance, pace and heart rate from the stats", () => {
    useData(fixture());
    const r = workoutRow(acts[0], { 1: { swim_pace_100m_s: 120.3 } });
    assert.equal(r.name, "Swim");
    assert.equal(r.time, "1h 00m");
    assert.equal(r.detail, "2.00\u00a0km, 2:00 /100 m, 120 bpm");
    const run = workoutRow(acts[2], { 3: { pace_s_per_km: 360 } });
    assert.equal(run.detail, "5.00\u00a0km, 6:00 /km");
  });
  test("a workout with almost nothing in it still gives a row", () => {
    const r = workoutRow({ startTimeLocal: "2026-12-02 07:00:00", type: "walking" }, undefined, { withDate: true });
    assert.equal(r.name, "Walking");
    assert.equal(r.detail, "Wed 2 Dec");
    assert.equal(r.time, "");
  });
});

describe("todaysPlan", () => {
  test("lists what is still planned today and a line that follows the verdict", () => {
    useData(fixture());
    const recorded = todaysPlan(buildSchedule({ state: schedState() }), "go");
    assert.ok(!recorded.items.some((it) => it.kind === "climb"));
    const d = fixture();
    useData({ ...d, activities: d.activities.filter((a) => a.type !== "bouldering") });
    const plan = buildSchedule({ state: schedState() });
    const p = todaysPlan(plan, "go");
    assert.ok(p.items.length);
    for (const it of p.items) assert.ok(it.title && typeof it.minutes === "number");
    assert.equal(p.line, "");
    assert.ok(todaysPlan(plan, "easy").line);
  });
  test("no plan, no rows", () => assert.equal(todaysPlan(null, "go"), null));
});
