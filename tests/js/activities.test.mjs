// The numbers each sport shows in the Activities log and at the top of the detail sheet (views/activities.js, statsFor).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { act, tinyData, useData } from "./helpers.mjs";

const { statsFor } = await import("../../site/js/views/activities.js");
const labels = (a) => statsFor(a).map(([, l]) => l);

describe("statsFor", () => {
  test("running: distance, time, pace, heart rate", () => {
    useData(tinyData());
    const s = statsFor(act(1, { type: "running", duration: 1800, distance: 6000, averageSpeed: 3, averageHR: 150 }));
    assert.deepEqual(s, [["6.00 km", "Distance"], ["30:00", "Time"], ["5:33", "Pace /km"], ["150 bpm", "Heart rate"]]);
  });
  test("swimming: pace per 100 m without the unit in the number, SWOLF in place of heart rate", () => {
    useData(tinyData());
    const s = statsFor(act(1, { type: "lap_swimming", duration: 2400, elapsedDuration: 2700, distance: 1500, averageSpeed: 0.8333, averageSwolf: 38, averageHR: 120 }));
    assert.deepEqual(s, [["1.50 km", "Distance"], ["45:00", "Time"], ["2:00", "Pace /100 m"], ["38", "SWOLF"]]);
  });
  test("cycling shows speed, not pace", () => {
    useData(tinyData());
    assert.deepEqual(labels(act(1, { type: "cycling", distance: 20000, averageSpeed: 8, averageHR: 140 })), ["Distance", "Time", "Speed", "Heart rate"]);
  });
  test("strength without Hevy: time, sets, reps, heart rate", () => {
    useData(tinyData());
    assert.deepEqual(labels(act(1, { type: "strength_training", totalSets: 12, activeSets: 10, totalReps: 90, averageHR: 110 })), ["Time", "Sets", "Reps", "Heart rate"]);
  });
  test("an activity without distance or sets (climbing): time, heart rate, load, aerobic effect; missing values are dropped", () => {
    useData(tinyData());
    assert.deepEqual(labels(act(1, { type: "bouldering", averageHR: 118, activityTrainingLoad: 88, aerobicTrainingEffect: 2.1 })), ["Time", "Heart rate", "Training load", "Aerobic effect"]);
    assert.deepEqual(labels(act(1, { type: "bouldering", activityTrainingLoad: null })), ["Time"]);
  });
  test("never more than four numbers", () => {
    useData(tinyData());
    assert.ok(statsFor(act(1, { type: "running", distance: 5000, averageSpeed: 3, averageHR: 150, totalSets: 3 })).length <= 4);
  });
});
