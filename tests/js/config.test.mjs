// The tuning constants in site/js/config.js: shape and internal consistency (not the tuning values themselves).
import { test } from "node:test";
import assert from "node:assert/strict";
import "./helpers.mjs";
import * as C from "../../site/js/config.js";

test("exports every tuning object the app imports", () => {
  for (const k of ["TS", "VO", "RD", "HV", "GS", "SCH", "TEMPO", "MUSCLE_GROUP", "GROUPS", "FOCUS_TARGETS", "PASS_KEY", "SYNC_STALE_MIN", "FRESH_FETCH_MIN"]) assert.ok(k in C, k);
});
test("training and gym status thresholds are ordered so every rule can be reached", () => {
  for (const T of [C.TS, C.GS]) {
    assert.ok(T.detrain < T.recovery && T.recovery <= T.productiveMin && T.productiveMin <= T.peakMax && T.peakMax < T.overStressed && T.overStressed < T.over);
    assert.ok(T.trendCut > 0 && T.trendCut < 1);
  }
  assert.ok(C.GS.over > C.TS.over, "lifting weeks are lumpier, so the gym limit is higher");
});
test("readiness weights are positive and sum to 1; labels cover 0-100 from high to low", () => {
  const w = Object.values(C.RD.weights);
  assert.ok(w.every((x) => x > 0));
  assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.deepEqual(Object.keys(C.RD.weights).sort(), ["hrv", "load", "rhr", "sleep"]);
  assert.ok(C.RD.minParts <= Object.keys(C.RD.weights).length);
  assert.equal(C.RD.labels.at(-1)[0], 0);
  C.RD.labels.forEach(([min, label, tone]) => { assert.equal(typeof label, "string"); assert.ok(["good", "warning", "serious", "critical"].includes(tone), tone); assert.ok(min >= 0 && min <= 100); });
});
test("VO2 ranges are sane", () => {
  assert.ok(C.VO.hrrLo < C.VO.hrrHi && C.VO.swimHrrLo < C.VO.swimHrrHi && C.VO.hrrHi <= 1);
  assert.ok(C.VO.swimTechSwolf > 1);
});
test("muscle groups map to listed groups; focus targets are ranges", () => {
  const groups = C.GROUPS.map((g) => g[0]);
  Object.values(C.MUSCLE_GROUP).forEach((g) => assert.ok(groups.includes(g), g));
  C.FOCUS_TARGETS.forEach((t) => assert.ok(t.lo < t.hi && t.lo >= 0 && t.hi <= 1));
});
test("the plan's session kinds each have a label, colour token and duration (icons come from icons.js, not emoji)", () => {
  Object.entries(C.SCH.kinds).forEach(([k, v]) => { assert.ok(v.label && /^--act-/.test(v.color) && !("icon" in v), k); assert.ok(C.SCH.minutes[k] > 0, k); });
  Object.keys(C.SCH.goals).forEach((g) => assert.ok(C.SCH.text[g], g));
});
test("config.js holds plain data only: importing it needs no DOM or storage", () => {
  assert.equal(typeof document, "undefined");
  assert.equal(typeof window, "undefined");
});
