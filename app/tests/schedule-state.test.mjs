// The saved plan (localStorage key garmin-schedule-v1) and the edits the Schedule tab makes. The key and the shape must
// not change: a phone that saved a plan with the old app has to keep it after the switch.
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { TODAY, dayPlus, useFixture } from "./schedule-helpers.mjs";
import { SCH } from "../src/lib/config.js";
import * as A from "../src/lib/schedule-actions.js";
import * as S from "../src/lib/schedule.js";
import { SCHEDULE_TYPE, iconName } from "../src/lib/icons.js";

const read = () => JSON.parse(localStorage.getItem(SCH.key));
beforeEach(() => useFixture());

describe("storage contract", () => {
  test("the key is exactly garmin-schedule-v1", () => assert.equal(SCH.key, "garmin-schedule-v1"));
  test("a save writes plain JSON with the same field names as before", () => {
    A.setGoal("maintain");
    const st = read();
    assert.deepEqual(Object.keys(st).sort(), ["capSince", "custom", "done", "goal", "improveSince", "moves", "skip"]);
    assert.equal(st.goal, "maintain");
    assert.equal(st.improveSince, null);
  });
  test("a plan saved by the old app (every field set) loads unchanged", () => {
    const old = { goal: "recover", moves: { [dayPlus(TODAY, 3)]: ["swim", "bike"] }, done: { [`${TODAY}:climb`]: true }, skip: { [`${dayPlus(TODAY, 1)}:swim`]: true }, custom: { [`${TODAY}:climb`]: 165, [`${dayPlus(TODAY, 3)}:bike`]: 60 }, improveSince: "2026-11-20", capSince: "2026-11-25" };
    localStorage.setItem(SCH.key, JSON.stringify(old));
    assert.deepEqual(S.schedState(), old);
  });
  test("migration: a plan from before climbing lengths, goals or progress dates fills the missing fields", () => {
    localStorage.setItem(SCH.key, JSON.stringify({ moves: {}, done: { [`${TODAY}:climb`]: true } }));
    assert.deepEqual(S.schedState(), { goal: "improve", moves: {}, done: { [`${TODAY}:climb`]: true }, skip: {}, custom: {}, improveSince: null, capSince: null });
  });
  test("migration: unknown goal, broken JSON and a JSON null all give the defaults", () => {
    for (const raw of ['{"goal":"bogus"}', "{not json", "null", "[]"]) {
      localStorage.setItem(SCH.key, raw);
      assert.equal(S.schedState().goal, "improve", raw);
      assert.deepEqual(S.schedState().moves, {}, raw);
    }
  });
  test("entries older than 14 days are dropped in every bag when loading", () => {
    localStorage.setItem(SCH.key, JSON.stringify({ moves: { "2026-11-01": ["swim"], [TODAY]: [] }, done: { "2026-11-01:climb": true }, skip: { "2026-11-10:swim": true }, custom: { "2026-11-01:climb": 200 } }));
    const st = S.schedState();
    assert.deepEqual(Object.keys(st.moves), [TODAY]);
    assert.deepEqual([st.done, st.skip, st.custom], [{}, {}, {}]);
  });
});

describe("edits", () => {
  const D = (n) => dayPlus(TODAY, n);
  test("setGoal: Improve starts the easier-week count today, any other goal clears it, and the bike progression restarts", () => {
    localStorage.setItem(SCH.key, JSON.stringify({ capSince: "2026-11-25" }));
    A.setGoal("improve");
    assert.deepEqual([read().goal, read().improveSince, read().capSince], ["improve", TODAY, null]);
    A.setGoal("recover");
    assert.deepEqual([read().goal, read().improveSince], ["recover", null]);
  });
  test("toggleSkip and toggleDone flip and clear", () => {
    A.toggleSkip(`${D(1)}:swim`); assert.equal(read().skip[`${D(1)}:swim`], true);
    A.toggleSkip(`${D(1)}:swim`); assert.deepEqual(read().skip, {});
    A.toggleDone(`${TODAY}:climb`); assert.equal(read().done[`${TODAY}:climb`], true);
    A.toggleDone(`${TODAY}:climb`); assert.deepEqual(read().done, {});
  });
  test("setClimbLength clamps to 90-240 in 15 min steps", () => {
    A.setClimbLength(`${TODAY}:climb`, "150"); assert.equal(read().custom[`${TODAY}:climb`], 150);
    A.setClimbLength(`${TODAY}:climb`, 9999); assert.equal(read().custom[`${TODAY}:climb`], 240);
    A.setClimbLength(`${TODAY}:climb`, "x"); assert.equal(read().custom[`${TODAY}:climb`], 105);
  });
  test("addSession, moveSession and removeSession keep lengths with the session and refuse duplicates", () => {
    assert.equal(A.addSession(D(3), "bike", 45), true);
    assert.equal(A.addSession(D(3), "bike", 45), false);
    assert.deepEqual(read().moves[D(3)], ["bike"]); // Saturday-style free day: the standard sessions of that weekday plus the new one
    assert.equal(read().custom[`${D(3)}:bike`], 45);
    assert.equal(A.moveSession(D(3), "bike", D(4)), true);
    assert.equal(read().custom[`${D(4)}:bike`], 45);
    assert.equal(read().custom[`${D(3)}:bike`], undefined);
    assert.equal(A.moveSession(D(4), "bike", D(4)), false);
    assert.equal(A.removeSession(D(4), "bike"), true);
    assert.equal(read().custom[`${D(4)}:bike`], undefined);
    assert.equal(A.removeSession(D(4), "bike"), false);
  });
  test("catchUp adds the missed kind on the free day and marks the missed one skipped", () => {
    A.catchUp("2026-11-29:lift-upper", "lift-upper", D(3));
    assert.ok(read().moves[D(3)].includes("lift-upper"));
    assert.equal(read().skip["2026-11-29:lift-upper"], true);
  });
  test("resetWeek clears moves, skips and lengths, keeps ticks and the goal", () => {
    A.setGoal("maintain"); A.addSession(D(3), "swim"); A.toggleSkip(`${D(1)}:swim`); A.toggleDone(`${TODAY}:climb`); A.setClimbLength(`${TODAY}:climb`, 150);
    A.resetWeek();
    const st = read();
    assert.deepEqual([st.moves, st.skip, st.custom], [{}, {}, {}]);
    assert.equal(st.done[`${TODAY}:climb`], true);
    assert.equal(st.goal, "maintain");
  });
  test("trackProgress saves improveSince once, and capSince only for a capped Improve plan", () => {
    const st = { goal: "improve", moves: {}, done: {}, skip: {}, custom: {}, improveSince: null, capSince: null };
    localStorage.setItem(SCH.key, JSON.stringify(st));
    assert.equal(A.trackProgress({ goal: "improve", capped: false, deload: false, today: TODAY }), true);
    assert.equal(read().improveSince, TODAY);
    assert.equal(A.trackProgress({ goal: "improve", capped: false, deload: false, today: TODAY }), false);
    assert.equal(A.trackProgress({ goal: "improve", capped: true, deload: false, today: TODAY }), true);
    assert.equal(read().capSince, TODAY);
    A.setGoal("maintain");
    assert.equal(A.trackProgress({ goal: "maintain", capped: true, deload: false, today: TODAY }), false);
  });
});

test("the Schedule bike kind uses the indoor bike icon, the others their activity icons", () => {
  assert.equal(iconName(SCHEDULE_TYPE.bike), "indoorbike");
  assert.deepEqual(Object.keys(SCH.kinds).map((k) => iconName(SCHEDULE_TYPE[k])), ["strength", "strength", "swim", "climbing", "indoorbike", "run"]);
});
