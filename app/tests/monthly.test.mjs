// The monthly summary logic: when it is due, the seen memory, and the sheet rows. The date is always passed in.
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { clearStorage, tinyData, useData } from "./helpers.mjs";
import * as M from "../src/lib/monthly.js";

beforeEach(() => { clearStorage(); useData(tinyData()); });

const rd = (key, value, previous, delta, direction, better) => ({ key, label: key, unit: "", value, previous, delta, direction, better });
const month = (over = {}) => ({
  month: "2026-11", label: "November", days_in_month: 30, days_with_data: 30, reason: null, sports: [], best_week: null,
  readings: [rd("workouts", 12, 10, 2, "up", null), rd("time", 7200, 3600, 3600, "up", null), rd("sleep", 25200, 26100, -900, "down", true),
    rd("sleep_score", 80, 78, 2, "up", true), rd("rhr", 51, 52, -1, "down", false), rd("hrv", 60, 60, 0, "flat", true)],
  ...over,
});

describe("window and due", () => {
  test("days 1 to 3 only, and only for the month that just ended", () => {
    for (const d of ["2026-12-01", "2026-12-02", "2026-12-03"]) assert.equal(M.monthlyShown(d, month()), true, d);
    for (const d of ["2026-12-04", "2026-12-10", "2026-11-02"]) assert.equal(M.monthlyShown(d, month()), false, d);
  });
  test("year boundary: January 2 shows December", () => {
    assert.equal(M.prevMonthKey("2027-01-02"), "2026-12");
    assert.equal(M.monthlyShown("2027-01-02", month({ month: "2026-12" })), true);
    assert.equal(M.monthlyShown("2027-01-02", month()), false);
  });
  test("null or too-little-data summaries never show", () => {
    assert.equal(M.monthlyShown("2026-12-02", null), false);
    assert.equal(M.monthlyShown("2026-12-02", undefined), false);
    assert.equal(M.monthlyShown("2026-12-02", { month: "2026-11", reason: "Fewer than 7 days with data" }), false);
  });
  test("due only until that month has been seen", () => {
    assert.equal(M.monthlyDue("2026-12-02", null, month()), true);
    assert.equal(M.monthlyDue("2026-12-02", "2026-10", month()), true);
    assert.equal(M.monthlyDue("2026-12-02", "2026-11", month()), false);
    assert.equal(M.monthlyDue("2026-12-10", null, month()), false);
  });
});

describe("seen memory", () => {
  test("round trip", () => {
    assert.equal(M.readSeen(), null);
    M.markSeen("2026-11");
    assert.equal(M.readSeen(), "2026-11");
  });
  test("broken storage reads as not seen and does not throw", () => {
    const real = globalThis.localStorage;
    globalThis.localStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
    try {
      assert.equal(M.readSeen(), null);
      assert.doesNotThrow(() => M.markSeen("2026-11"));
    } finally { globalThis.localStorage = real; }
  });
});

describe("rows", () => {
  test("time and sleep score ride along as notes, changes are written out", () => {
    const rows = Object.fromEntries(M.monthlyRows(month()).map((r) => [r.key, r]));
    assert.deepEqual(Object.keys(rows), ["workouts", "sleep", "rhr", "hrv"]);
    assert.equal(rows.workouts.note, "2h 00m");
    assert.equal(rows.workouts.change, "Up 2 from October");
    assert.equal(rows.sleep.value, "7h 00m");
    assert.equal(rows.sleep.note, "Score 80");
    assert.equal(rows.sleep.change, "Down 15m from October");
    assert.equal(rows.hrv.change, "Same as October");
  });
  test("colour follows meaning: none for load and flat, resting heart rate down is good", () => {
    const rows = Object.fromEntries(M.monthlyRows(month()).map((r) => [r.key, r.tone]));
    assert.deepEqual(rows, { workouts: "", sleep: "warning", rhr: "good", hrv: "" });
  });
  test("no previous month gives no change line", () => {
    const m = month({ readings: [rd("hrv", 60, null, null, null, true)] });
    assert.equal(M.monthlyRows(m)[0].change, "");
  });
});

describe("gap note", () => {
  test("only under 90 percent", () => {
    assert.equal(M.gapNote(month({ days_with_data: 27 })), "");
    assert.equal(M.gapNote(month({ days_with_data: 24, days_in_month: 31 })), "24 of 31 days with data");
  });
});
