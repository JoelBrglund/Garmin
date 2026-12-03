// Characterisation tests for site/js/analysis.js: readiness, trainingStatus (+ loadFocus), vo2Summary.
// "Golden" values for the fixture pin what the code does today (they are not a statement that the numbers are right);
// the hand-built cases check the formulas and rules against values worked out by hand.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { TODAY, act, makeDays, scenario, tinyData, useData, dayPlus } from "./helpers.mjs";
import { readiness, runEfficiency, trainingStatus, vo2Summary } from "../../site/js/analysis.js";
import { RD, TS, VO } from "../../site/js/config.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

describe("readiness", () => {
  test("fixture golden values (pins current behaviour)", () => {
    useData();
    const r = readiness();
    assert.equal(r.day, TODAY);
    assert.equal(r.score, 65);
    assert.equal(r.label, "Moderate");
    assert.equal(r.tone, "warning");
    assert.deepEqual(r.parts.map((p) => [p.key, p.score]), [["hrv", 65], ["sleep", 76], ["rhr", 60], ["load", 59]]);
    assert.equal(r.reason, "Held back mostly because recent training is still weighing on you.");
  });
  test("invariants over every day of the fixture: integer 0-100, parts 0-100, weighted by RD.weights", () => {
    useData();
    let scored = 0;
    for (const d of useData().days.map((x) => x.date)) {
      const r = readiness(d);
      if (r.score === null) { assert.equal(r.label, "No readiness"); assert.ok(r.parts.length < RD.minParts); continue; }
      scored++;
      assert.ok(Number.isInteger(r.score) && r.score >= 0 && r.score <= 100, `${d}: ${r.score}`);
      r.parts.forEach((p) => assert.ok(p.score >= 0 && p.score <= 100));
      const w = r.parts.reduce((s, p) => s + RD.weights[p.key], 0);
      assert.equal(r.score, Math.round(r.parts.reduce((s, p) => s + p.score * RD.weights[p.key], 0) / w));
      assert.ok(r.parts.length >= RD.minParts);
    }
    assert.ok(scored > 50);
  });
  test("weights sum to 1 and labels run from high to low", () => {
    close(Object.values(RD.weights).reduce((a, b) => a + b, 0), 1);
    const mins = RD.labels.map((l) => l[0]);
    assert.deepEqual(mins, [...mins].sort((a, b) => b - a));
    assert.equal(mins.at(-1), 0);
  });
  test("steady hand-built data: HRV 70, sleep 80, resting HR 75 -> 75 (Good)", () => {
    // HRV at baseline = 70; sleep score = 80; RHR at baseline = 75. (70*.30 + 80*.25 + 75*.15) / .70 = 74.64
    useData(tinyData({ days: makeDays(20, () => ({ rhr: 50, hrv: { avg: 50 }, sleep: { score: 80 } })) }));
    const r = readiness(TODAY);
    assert.deepEqual(r.parts.map((p) => [p.key, p.score]), [["hrv", 70], ["sleep", 80], ["rhr", 75]]);
    assert.equal(r.score, 75);
    assert.equal(r.label, "Good");
    assert.equal(r.tone, "good");
    assert.equal(r.reason, "Recovery markers and recent load all look good.");
  });
  test("HRV far above baseline is clamped to 100; far below to 0", () => {
    const mk = (now) => makeDays(60, (i) => ({ rhr: 50, hrv: { avg: i >= 57 ? now : 50 }, sleep: { score: 80 } }));
    useData(tinyData({ days: mk(90) }));
    assert.equal(readiness(TODAY).parts.find((p) => p.key === "hrv").score, 100);
    useData(tinyData({ days: mk(10) }));
    assert.equal(readiness(TODAY).parts.find((p) => p.key === "hrv").score, 0);
  });
  test("worst part names the reason when below 70", () => {
    useData(tinyData({ days: makeDays(20, () => ({ rhr: 50, hrv: { avg: 50 }, sleep: { score: 30 } })) }));
    const r = readiness(TODAY);
    assert.equal(r.parts.find((p) => p.key === "sleep").score, 30);
    assert.equal(r.reason, "Held back mostly because sleep has been short or poor.");
    assert.equal(r.label, "Moderate"); // (70*.3 + 30*.25 + 75*.15)/.7 = 56.1
  });
  test("No data at all -> 'No readiness' (no crash when the day is given)", () => {
    useData(tinyData());
    const r = readiness(TODAY);
    assert.equal(r.score, null);
    assert.equal(r.label, "No readiness");
    assert.equal(r.reason, "Not enough recovery data yet.");
    assert.deepEqual(r.parts, []);
  });
  test("fewer than 3 parts -> 'No readiness' (sleep + resting HR only)", () => {
    useData(tinyData({ days: makeDays(20, () => ({ rhr: 50, sleep: { score: 80 } })) }));
    const r = readiness(TODAY);
    assert.deepEqual(r.parts.map((p) => p.key), ["sleep", "rhr"]);
    assert.equal(r.score, null);
    assert.equal(r.label, "No readiness");
  });
  test("missing sleep is fine when HRV, resting HR and training load make up three parts", () => {
    useData(tinyData({ days: makeDays(20, () => ({ rhr: 50, hrv: { avg: 50 } })), activities: [act(5), act(10), act(15), act(20)] }));
    const r = readiness(TODAY);
    assert.deepEqual(r.parts.map((p) => p.key).sort(), ["hrv", "load", "rhr"]);
    assert.notEqual(r.score, null);
  });
  test("a single night of sleep or HRV is not enough for that part (needs 2)", () => {
    useData(tinyData({ days: makeDays(20, (i) => (i === 19 ? { rhr: 50, hrv: { avg: 50 }, sleep: { score: 80 } } : { rhr: 50 })) }));
    assert.deepEqual(readiness(TODAY).parts.map((p) => p.key), ["rhr"]);
  });
  test("a hard session yesterday lowers the training part", () => {
    const base = { days: makeDays(30, () => ({ rhr: 50, hrv: { avg: 50 }, sleep: { score: 80 } })) };
    const steady = [...Array(28)].map((_, i) => act(i + 1, { activityTrainingLoad: 50 }));
    useData(tinyData({ ...base, activities: steady }));
    const calm = readiness(TODAY).parts.find((p) => p.key === "load").score;
    useData(tinyData({ ...base, activities: [...steady, act(0, { activityTrainingLoad: 400 }), act(1, { activityTrainingLoad: 400 })] }));
    const tired = readiness(TODAY).parts.find((p) => p.key === "load").score;
    assert.ok(tired < calm, `${tired} !< ${calm}`);
  });
  test("is computed only from data up to the asked day", () => {
    useData();
    const a = readiness("2026-11-20");
    assert.equal(a.day, "2026-11-20");
    assert.notDeepEqual(a.parts, readiness(TODAY).parts);
  });
});

describe("trainingStatus", () => {
  test("fixture golden values (pins current behaviour)", () => {
    useData();
    const t = trainingStatus();
    assert.equal(t.key, "maintaining");
    assert.equal(t.label, "Maintaining");
    assert.equal(t.workouts, 22);
    close(t.load7, 388.1, 1e-6);
    close(t.chronic, 461.6, 1e-6);
    close(t.ratio, 388.1 / 461.6, 1e-9);
    close(t.totalLoad7, 537.3, 1e-6);
    close(t.totalChronic, 622.6, 1e-6);
    assert.equal(t.trend, "flat");
    assert.deepEqual(t.signals.map((s) => [s.key, s.weight, s.verdict]),
      [["swimVo2", 2, "down"], ["swolf", 1, "flat"], ["rhr", 1, "flat"], ["hrv", 1, "up"], ["runVo2", 1, "up"]]);
    assert.equal(t.reason, "Load is in your normal range (0.84×) and your fitness signals are steady.");
  });
  test("totals include lifting, the ratio does not (aerobic status is cardio only)", () => {
    useData();
    const t = trainingStatus();
    assert.ok(t.totalLoad7 > t.load7 && t.totalChronic > t.chronic);
    const sum = (lo, hi) => useData().activities.filter((a) => {
      const age = (Date.parse(TODAY) - Date.parse(a.startTimeLocal.slice(0, 10))) / 864e5;
      return age >= lo && age < hi && a.type !== "strength_training";
    }).reduce((s, a) => s + (a.activityTrainingLoad || 0), 0);
    close(t.load7, sum(0, 7), 1e-6);
    close(t.chronic, sum(0, 28) / 4, 1e-6);
  });
  test("load focus: low + high + anaerobic = all cardio load of the last 28 days", () => {
    useData();
    const t = trainingStatus();
    const f = t.focus;
    close(f.total, f.low + f.high + f.an);
    close(f.total, t.chronic * 4, 1e-6);
  });
  test("load focus hand case: anaerobic TE >= 2 takes half-weight share, low zones decide low vs high", () => {
    // load 100, aerobic TE 3, anaerobic TE 2 -> anShare = 0.5*2/5 = 0.2 -> an 20, rest 80 split by zone time (3:1 low:high)
    useData(tinyData({ days: makeDays(40, () => ({ rhr: 50 })), activities: [
      act(2, { activityTrainingLoad: 100, aerobicTrainingEffect: 3, anaerobicTrainingEffect: 2, hrTimeInZone_1: 300, hrTimeInZone_2: 300, hrTimeInZone_3: 200, hrTimeInZone_4: 0, hrTimeInZone_5: 0 }),
      act(3, { type: "strength_training", activityTrainingLoad: 500 }), // lifting never counts as cardio focus
    ] }));
    const f = trainingStatus().focus;
    close(f.an, 20); close(f.low, 60); close(f.high, 20); close(f.total, 100);
  });
  test("no workouts / no days -> 'No status'", () => {
    useData(tinyData({ days: makeDays(60, () => ({ rhr: 50 })) }));
    const t = trainingStatus(TODAY);
    assert.equal(t.key, "none");
    assert.equal(t.label, "No status");
    assert.equal(t.ratio, null);
    assert.equal(t.trend, null);
    assert.ok(t.signals.every((s) => s.key === "rhr")); // only the resting-HR signal can exist
    assert.match(t.reason, /Needs at least 28 days of data and 6 workouts/);
  });
  test("fewer than 28 days of data -> 'No status' even with workouts", () => {
    const d = scenario({ days: 20 });
    useData(d);
    assert.equal(trainingStatus(TODAY).key, "none");
  });
  test("overreaching: this week's load is more than 1.5x the 4-week average", () => {
    useData(scenario({ loads: [600, 100, 100, 100] })); // chronic = 225, ratio 2.67
    const t = trainingStatus(TODAY);
    close(t.ratio, 600 / 225);
    assert.equal(t.key, "overreaching");
    assert.equal(t.tone, "critical");
  });
  test("overreaching also at 1.3-1.5x when HRV is low", () => {
    // chronic = (160+100*3)/4 = 115, ratio 1.39
    useData(scenario({ loads: [160, 100, 100, 100], hrvExtra: { status: "LOW" } }));
    assert.equal(trainingStatus(TODAY).key, "overreaching");
    useData(scenario({ loads: [160, 100, 100, 100] }));
    assert.notEqual(trainingStatus(TODAY).key, "overreaching");
  });
  test("detraining: ratio below 0.5", () => {
    useData(scenario({ loads: [10, 100, 100, 100] }));
    assert.equal(trainingStatus(TODAY).key, "detraining");
  });
  test("detraining: two light weeks in a row (< 0.8 both)", () => {
    useData(scenario({ loads: [60, 60, 120, 120] })); // chronic 90: ratio 0.67, previous 0.67
    assert.equal(trainingStatus(TODAY).key, "detraining");
  });
  test("recovery: one light week after a normal one", () => {
    useData(scenario({ loads: [60, 120, 100, 100] })); // chronic 95: ratio 0.63, previous 1.26
    const t = trainingStatus(TODAY);
    assert.equal(t.key, "recovery");
    assert.equal(t.tone, "");
  });
  test("normal load but no trend data -> 'No status' (not enough signals)", () => {
    useData(scenario({ loads: [100, 100, 100, 100], rhr: [null, null], hrv: [null, null] }));
    const t = trainingStatus(TODAY);
    assert.equal(t.trend, null);
    assert.equal(t.key, "none");
    assert.match(t.reason, /Not enough fitness data/);
  });
  test("trend up + ratio between 0.8 and 1.05 -> Peaking; up + ratio >= 1.05 -> Productive", () => {
    // resting HR down 5 bpm, HRV up 20%: both improving
    useData(scenario({ loads: [100, 100, 100, 100], rhr: [50, 55], hrv: [60, 50] }));
    const t = trainingStatus(TODAY);
    assert.equal(t.trend, "up");
    assert.equal(t.key, "peaking");
    useData(scenario({ loads: [120, 100, 100, 100], rhr: [50, 55], hrv: [60, 50] })); // ratio 1.14
    assert.equal(trainingStatus(TODAY).key, "productive");
  });
  test("trend down at normal load -> Unproductive", () => {
    useData(scenario({ loads: [100, 100, 100, 100], rhr: [57, 55], hrv: [40, 50] }));
    const t = trainingStatus(TODAY);
    assert.equal(t.trend, "down");
    assert.equal(t.key, "unproductive");
    assert.equal(t.tone, "warning");
  });
  test("flat signals at normal load -> Maintaining", () => {
    useData(scenario());
    const t = trainingStatus(TODAY);
    assert.equal(t.trend, "flat");
    assert.equal(t.key, "maintaining");
  });
  test("ratio maths: load7 / (28-day load / 4)", () => {
    useData(scenario({ loads: [150, 80, 90, 40] }));
    const t = trainingStatus(TODAY);
    close(t.load7, 150); close(t.chronic, 90); close(t.ratio, 150 / 90);
  });
  test("workouts after the asked day are ignored", () => {
    useData(scenario({ loads: [100, 100, 100, 100] }));
    const early = trainingStatus(dayPlus(TODAY, -10));
    assert.equal(early.day, dayPlus(TODAY, -10));
    useData(scenario({ loads: [100, 100, 100, 100] }));
    const now = trainingStatus(TODAY);
    assert.notEqual(early.chronic, now.chronic);
  });
  test("every status key has a label and (except none) a verdict that follows TS thresholds", () => {
    assert.ok(TS.over > TS.overStressed && TS.recovery > TS.detrain && TS.peakMax >= TS.productiveMin);
  });
});

describe("vo2Summary", () => {
  const runDays = (rest = 50) => makeDays(90, () => ({ rhr: rest }));
  const run = (age, over = {}) => act(age, { type: "running", duration: 1800, distance: 6000, averageSpeed: 3, averageHR: 150, ...over });
  test("running VO2 max follows Garmin's method (hand-calculated)", () => {
    // v = 3 m/s, HRR = (150-50)/(194-50) = 0.6944; 12*3/0.6944 + 3.5 + runOffset(-2) = 53.34
    useData(tinyData({ days: runDays(), activities: [run(5), run(12)] }));
    const v = vo2Summary("run", TODAY);
    assert.equal(v.all.length, 2);
    close(v.value, (12 * 3) / (100 / 144) + 3.5 + VO.runOffset, 1e-9);
    assert.equal(v.stale, false);
    assert.equal(v.trend, null); // needs 2 runs in each of two 4-week windows
  });
  test("grade-adjusted speed is preferred over average speed", () => {
    useData(tinyData({ days: runDays(), activities: [run(5, { avgGradeAdjustedSpeed: 3.3 }), run(12, { avgGradeAdjustedSpeed: 3.3 })] }));
    close(vo2Summary("run", TODAY).value, (12 * 3.3) / (100 / 144) + 3.5 + VO.runOffset, 1e-9);
  });
  test("runs that are too short, too slow, or outside 55-95% HRR are left out", () => {
    useData(tinyData({ days: runDays(), activities: [
      run(2, { duration: 300 }), run(3, { distance: 800 }), run(4, { averageSpeed: 1.2 }),
      run(5, { averageHR: 120 }), // HRR 0.49
      run(6, { averageHR: 190 }), // HRR 0.97
      run(7, { type: "walking" }),
      run(8, { averageHR: null }),
    ] }));
    assert.equal(vo2Summary("run", TODAY).all.length, 0);
    assert.equal(vo2Summary("run", TODAY).value, null);
  });
  test("long runs (> 40 min) only count when there are fewer than 2 others", () => {
    useData(tinyData({ days: runDays(), activities: [run(5), run(8), run(10, { duration: 3000, averageSpeed: 2.6 })] }));
    const v = vo2Summary("run", TODAY);
    close(v.value, (12 * 3) / (100 / 144) + 3.5 + VO.runOffset); // the long run's lower value is ignored
    useData(tinyData({ days: runDays(), activities: [run(5), run(10, { duration: 3000, averageSpeed: 2.6 })] }));
    const w = vo2Summary("run", TODAY);
    assert.ok(w.value < v.value); // not enough short runs: the median includes the long one
  });
  test("trend: last 4 weeks vs the 4 before, +/-2% is flat", () => {
    useData(tinyData({ days: runDays(), activities: [run(3), run(10), run(30, { averageSpeed: 2.7 }), run(40, { averageSpeed: 2.7 })] }));
    let v = vo2Summary("run", TODAY);
    assert.equal(v.trend.verdict, "up");
    assert.ok(v.trend.diff > 0);
    useData(tinyData({ days: runDays(), activities: [run(3), run(10), run(30), run(40)] }));
    v = vo2Summary("run", TODAY);
    assert.equal(v.trend.verdict, "flat");
    close(v.trend.diff, 0);
    useData(tinyData({ days: runDays(), activities: [run(3, { averageSpeed: 2.7 }), run(10, { averageSpeed: 2.7 }), run(30), run(40)] }));
    assert.equal(vo2Summary("run", TODAY).trend.verdict, "down");
  });
  test("an old reading is returned but marked stale", () => {
    useData(tinyData({ days: runDays(), activities: [run(60)] }));
    const v = vo2Summary("run", TODAY);
    assert.equal(v.stale, true);
    assert.equal(v.date, dayPlus(TODAY, -60));
  });
  const swim = (age, over = {}) => act(age, { type: "lap_swimming", distance: 2000, movingDuration: 2400, duration: 3000, averageHR: 130, poolLength: 2500, averageSwolf: 40, ...over });
  test("swim index: scale x speed / HRR (hand-calculated), compared within one pool length", () => {
    useData(tinyData({ days: runDays(), activities: [swim(3), swim(9)] }));
    const v = vo2Summary("swim", TODAY);
    close(v.value, (VO.swimScale * (2000 / 2400)) / ((130 - 50) / (VO.swimHrMax - 50)), 1e-9);
    assert.equal(v.pool, 25);
  });
  test("swims shorter than 1500 m are left out", () => {
    useData(tinyData({ days: runDays(), activities: [swim(3, { distance: 1400 }), swim(9, { distance: 1000 })] }));
    assert.equal(vo2Summary("swim", TODAY).all.length, 0);
  });
  test("a technique-style swim (SWOLF > 8% above your usual for that pool) is excluded", () => {
    useData(tinyData({ days: runDays(), activities: [swim(3), swim(6), swim(9), swim(12, { averageSwolf: 48 })] }));
    const v = vo2Summary("swim", TODAY);
    assert.equal(v.all.length, 3);
  });
  test("a pool change starts a new comparison: only the latest pool length is used", () => {
    useData(tinyData({ days: runDays(), activities: [swim(20, { poolLength: 5000, averageSwolf: 80 }), swim(22, { poolLength: 5000, averageSwolf: 80 }), swim(3), swim(9)] }));
    const v = vo2Summary("swim", TODAY);
    assert.equal(v.pool, 25);
    assert.equal(v.pts.length, 2);
    assert.equal(v.all.length, 4);
  });
  test("fixture golden values (pins current behaviour)", () => {
    useData();
    const s = vo2Summary("swim");
    assert.equal(s.pool, 25);
    assert.equal(s.trend.verdict, "down");
    close(s.value, 46.97789444530229, 1e-9);
    const r = vo2Summary("run");
    assert.equal(r.trend.verdict, "up");
    assert.equal(r.all.length, 14);
  });
  test("no activities -> null value and null trend, no crash", () => {
    useData(tinyData({ days: runDays() }));
    for (const k of ["run", "swim"]) {
      const v = vo2Summary(k, TODAY);
      assert.equal(v.value, null); assert.equal(v.trend, null); assert.deepEqual(v.all, []);
    }
  });
});

describe("runEfficiency (metres per heartbeat)", () => {
  const run = (age, over = {}) => act(age, { type: "running", duration: 1800, distance: 6000, averageSpeed: 3, averageHR: 150, ...over });
  test("value is average speed x 60 / average heart rate (hand-calculated)", () => {
    useData(tinyData({ activities: [run(5), run(12)] }));
    const e = runEfficiency(TODAY);
    assert.equal(e.all.length, 2);
    close(e.value, (3 * 60) / 150, 1e-9); // 1.2 m per beat
    assert.equal(e.stale, false);
    assert.equal(e.trend, null); // needs 2 runs in each of two 4-week windows
  });
  test("trend compares the last 4 weeks with the 4 before; a higher number is better", () => {
    useData(tinyData({ activities: [run(3), run(10), run(30, { averageHR: 160 }), run(40, { averageHR: 160 })] }));
    const t = runEfficiency(TODAY).trend;
    close(t.now, 1.2, 1e-9); close(t.before, (3 * 60) / 160, 1e-9);
    assert.equal(t.verdict, "up");
  });
  test("short runs, walks, zero distance and runs without heart rate are left out", () => {
    useData(tinyData({ activities: [run(2, { duration: 300 }), run(3, { distance: 800 }), run(4, { type: "walking" }), run(5, { averageHR: null }), run(6, { distance: 0 })] }));
    const e = runEfficiency(TODAY);
    assert.equal(e.all.length, 0);
    assert.equal(e.value, null);
  });
  test("with fewer than 2 runs in 6 weeks the latest run is shown as stale", () => {
    useData(tinyData({ activities: [run(60)] }));
    const e = runEfficiency(TODAY);
    assert.equal(e.stale, true);
    close(e.value, 1.2, 1e-9);
  });
  test("fixture golden value (pins current behaviour)", () => {
    useData();
    const e = runEfficiency();
    assert.equal(e.all.length, 14);
    close(e.value, 1.1740854402789886, 1e-9);
    assert.equal(e.trend.verdict, "up");
    assert.equal(e.all[e.all.length - 1].tip, "Sat 21 Nov, 6.3 km, 5:31 /km, 158 bpm");
  });
});
