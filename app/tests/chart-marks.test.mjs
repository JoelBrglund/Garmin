import test from "node:test";
import assert from "node:assert/strict";
import { chartMarks } from "../src/lib/chart-marks.js";

const data = { summary: { chart_marks: [{ date: "2026-12-01", kind: "hard" }, { date: "2026-12-01", kind: "poor_sleep" }, { date: "2026-11-01", kind: "hard" }, { date: "2026-12-02", kind: "odd" }] } };

test("marks are limited to the chart's dates and to known kinds, with a label", () => {
  assert.deepEqual(chartMarks(data, ["2026-11-30", "2026-12-01", "2026-12-02"]), [
    { x: "2026-12-01", kind: "hard", label: "Hard session" }, { x: "2026-12-01", kind: "poor_sleep", label: "Poor sleep" },
  ]);
});

test("no summary or no marks gives an empty list", () => {
  assert.deepEqual(chartMarks(null, ["2026-12-01"]), []);
  assert.deepEqual(chartMarks({ summary: {} }, ["2026-12-01"]), []);
});
