import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { dataIssue, planLine, readinessAction, sleepNote } from "../../site/js/today-copy.js";

describe("planLine", () => {
  const need = { required: 2, remaining: 2, hasHard: true };
  test("bands match the planner threshold (55) and the 70 split", () => {
    assert.equal(planLine(70, need), "Good to go. Train as planned.");
    assert.equal(planLine(69, need), "Train as planned, but keep the effort controlled.");
    assert.equal(planLine(55, need), "Train as planned, but keep the effort controlled.");
    assert.equal(planLine(54, need), "Go easy today. Shorten or swap the hard session.");
  });
  test("low readiness without a hard session never mentions one", () => {
    assert.equal(planLine(40, { ...need, hasHard: false }), "Go easy today. Keep the session light.");
  });
  test("rest day, all done, no readiness", () => {
    assert.equal(planLine(80, { required: 0 }), "Rest day. Recovery is the plan.");
    assert.equal(planLine(80, { required: 1, remaining: 0 }), "Today's sessions are done.");
    assert.equal(planLine(null, need), "");
  });
});

describe("readinessAction", () => {
  test("one action per band, none without a score", () => {
    assert.equal(readinessAction(90), "Ready for hard training.");
    assert.equal(readinessAction(70), "Ready to train.");
    assert.equal(readinessAction(60), "Take it a little easier.");
    assert.equal(readinessAction(45), "Go easy today.");
    assert.equal(readinessAction(10), "Rest, or keep it very light.");
    assert.equal(readinessAction(null), "");
  });
});

describe("dataIssue", () => {
  test("none", () => { assert.equal(dataIssue([]), null); assert.equal(dataIssue(undefined), null); });
  test("one failure", () => {
    const r = dataIssue(["weight: HTTPError: 500"]);
    assert.equal(r.chip, "Weight not updated");
    assert.equal(r.message, "Weight didn't update. Everything else is current.");
  });
  test("several failures, deduplicated, friendly names", () => {
    const r = dataIssue(["weight: X", "sleep: Y", "heart rate (today): Z", "heart rate (today): Z"]);
    assert.equal(r.message, "Weight, sleep and today's heart rate didn't update. Everything else is current.");
    assert.equal(r.chip, "3 items not updated");
    assert.equal(dataIssue(["weight: X", "sleep: Y"]).message, "Weight and sleep didn't update. Everything else is current.");
  });
  test("unknown labels fall back to the raw label; many failures are summarised", () => {
    assert.equal(dataIssue(["mystery: boom"]).message, "Mystery didn't update. Everything else is current.");
    assert.match(dataIssue(["a: x", "b: x", "c: x", "d: x"]).message, /^Several items/);
  });
});

describe("sleepNote", () => {
  test("drops Garmin's positive/negative tag and keeps REM and HRV capitals", () => {
    assert.equal(sleepNote("NEGATIVE_LONG_BUT_NOT_ENOUGH_REM", null), "Long but not enough REM.");
    assert.equal(sleepNote("POSITIVE_LONG_AND_DEEP", "HRV_BALANCED"), "Long and deep. HRV balanced.");
    assert.equal(sleepNote(null, null), "");
  });
});
