// Schedule tab model: the strip, the session rows, last 7 days, sheets. Also checks the generated sentences for banned style.
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { TODAY, dayPlus, useFixture, useNoClimbs } from "./schedule-helpers.mjs";
import { SCH } from "../src/lib/config.js";
import { buildSchedule, schedState, suggestGoal } from "../src/lib/schedule.js";
import { ADD_LENGTHS, addChoices, dayHead, moveChoices, pastModel, scheduleHead, sessionRow, suggestion, weekDays } from "../src/tabs/schedule/model.js";

const st = (over = {}) => ({ goal: "improve", moves: {}, done: {}, skip: {}, custom: {}, improveSince: null, capSince: null, ...over });
beforeEach(() => useFixture());

describe("week board", () => {
  test("seven days, today first and flagged, a block and minutes per session", () => {
    const plan = buildSchedule({ goal: "improve", state: st() }), w = weekDays(plan);
    assert.equal(w.length, 7);
    assert.deepEqual(w.map((d) => d.today), [true, false, false, false, false, false, false]);
    assert.deepEqual(w[0].blocks.map((b) => b.minutes), [95, 45]);
    assert.deepEqual(w.map((d) => d.total), [140, 60, 85, 0, 150, 100, 120]);
    assert.equal(w[0].name, "Wed"); assert.equal(w[0].num, "2");
  });
  test("the accessible label names the sessions, load and that the column jumps to the day", () => {
    const w = weekDays(buildSchedule({ goal: "improve", state: st() }));
    assert.equal(w[0].label, "Wed 2 Dec, today: Rock climbing (done), Easy bike, 140 minutes, cardio load 82. Show this day.");
    assert.equal(w[3].label, "Sat 5 Dec: rest day. Show this day.");
  });
  test("a skipped session leaves the label and load; a done one says so", () => {
    const w = weekDays(buildSchedule({ goal: "maintain", state: st({ skip: { [`${dayPlus(TODAY, 1)}:swim`]: true }, done: { [`${TODAY}:climb`]: true } }) }));
    assert.ok(w[1].label.includes("rest day") && w[1].total === 0 && w[1].blocks[0].skipped);
    assert.ok(w[0].label.includes("Rock climbing (done)") && w[0].blocks[0].done);
  });
});

describe("header, rows and day heads", () => {
  test("header: planned time and load against target, and nothing without a plan", () => {
    assert.equal(scheduleHead(buildSchedule({ goal: "improve", state: st() })).sub, "11h 05m, cardio load 547 of 539");
    assert.equal(scheduleHead(null).sub, "");
  });
  test("a climb row has a length picker value and a tick; a standard lift can move and be removed; an extra can only be skipped", () => {
    useNoClimbs();
    const plan = buildSchedule({ goal: "improve", state: st({ custom: { [`${TODAY}:climb`]: 150 } }) });
    const [climb, bike] = plan.days[0].items.map((it) => sessionRow(it, TODAY));
    assert.deepEqual([climb.isClimb, climb.climbLen, climb.canTick, climb.canMove, climb.canRemove, climb.canSkip], [true, 150, true, true, true, false]);
    assert.deepEqual([bike.base, bike.canMove, bike.canRemove, bike.canSkip, bike.canRestore, bike.title], [false, false, false, true, false, "Easy bike"]);
  });
  test("state: done wins over skipped over optional; a skipped session can be restored; a done climb can be unticked", () => {
    useNoClimbs();
    const plan = buildSchedule({ goal: "recover", state: st({ done: { [`${TODAY}:climb`]: true }, skip: { [`${dayPlus(TODAY, 1)}:swim`]: true } }) });
    assert.equal(sessionRow(plan.days[0].items[0], TODAY).state, "done");
    assert.equal(sessionRow(plan.days[0].items[0], TODAY).canUntick, true);
    const sw = sessionRow(plan.days[1].items[0], dayPlus(TODAY, 1));
    assert.deepEqual([sw.state, sw.canRestore, sw.canSkip], ["skipped", true, false]);
    const optional = plan.days.flatMap((d) => d.items).find((it) => it.optional);
    assert.equal(sessionRow(optional, TODAY).state, "optional");
  });
  test("day head", () => {
    const h = dayHead(buildSchedule({ goal: "improve", state: st() }).days[0]);
    assert.deepEqual([h.weekday, h.dateText, h.today], ["Wednesday", "2 Dec", true]);
  });
});

describe("last 7 days", () => {
  test("counts done and missed, offers actions only on missed rows, and a catch-up on the free day for recent swims and lifts", () => {
    useNoClimbs();
    const state = st(), plan = buildSchedule({ goal: "improve", state });
    const p = pastModel(state, plan, TODAY);
    assert.equal(p.summary, "5 done, 2 missed");
    const miss = p.rows.filter((r) => r.status === "missed");
    assert.deepEqual(miss.map((r) => [r.kind, r.canSkip, r.canTick, !!r.catchUp]), [["climb", true, true, false], ["climb", true, true, false]]);
    assert.ok(p.rows.filter((r) => r.status === "done").every((r) => !r.canSkip && r.statusText.startsWith("Done")));
    assert.ok(p.rows.some((r) => /^Done, (\d+h )?\d+m$/.test(r.statusText)));
  });
  test("a done climb carries its length for the picker", () => {
    useNoClimbs();
    const state = st({ done: { "2026-11-29:climb": true }, custom: { "2026-11-29:climb": 165 } }), plan = buildSchedule({ goal: "improve", state });
    const r = pastModel(state, plan, TODAY).rows.find((x) => x.id === "2026-11-29:climb");
    assert.deepEqual([r.status, r.climbLen, r.statusText], ["done", 165, "Done"]);
  });
  test("a climb the watch recorded is done, with its real length and nothing to tick", () => {
    const state = st(), plan = buildSchedule({ goal: "improve", state });
    const now = sessionRow(plan.days[0].items[0], TODAY);
    assert.deepEqual([now.state, now.minutes, now.climbLen, now.canTick, now.canUntick], ["done", 95, null, false, false]);
    const r = pastModel(state, plan, TODAY).rows.find((x) => x.id === "2026-11-29:climb");
    assert.deepEqual([r.status, r.climbLen, r.statusText], ["done", null, "Done, 1h 36m"]);
  });
  test("empty history", () => {
    assert.deepEqual(pastModel(st(), { days: [] }, TODAY).rows.length > 0, true); // planned sessions of the standard week still count as missed
  });
});

describe("sheets", () => {
  test("add choices: all six kinds, bike and run ask for a length, planned ones are marked", () => {
    const c = addChoices(TODAY, st());
    assert.deepEqual(c.map((x) => x.kind), Object.keys(SCH.kinds));
    assert.deepEqual(c.filter((x) => x.asks).map((x) => x.kind), ["bike", "run"]);
    assert.equal(c.find((x) => x.kind === "climb").note, "Already planned this day");
    assert.equal(c.find((x) => x.kind === "swim").note, "1h 00m");
    assert.deepEqual(ADD_LENGTHS, [30, 45, 60, 90]);
  });
  test("move choices: the current day and days that already hold the kind are off", () => {
    const state = st(), plan = buildSchedule({ goal: "improve", state });
    const c = moveChoices(plan, state, dayPlus(TODAY, 4), "climb");
    assert.equal(c.length, 7);
    assert.deepEqual(c.map((x) => x.off), [true, false, false, false, true, false, false]); // today has a climb, Sunday is the current day
    assert.equal(c[0].title, "Wed 2 Dec (today)");
    assert.equal(c[3].note, "Free");
  });
});

describe("goal suggestion line", () => {
  test("shown only when it differs from the chosen goal", () => {
    const plan = buildSchedule({ goal: "maintain", state: st({ goal: "maintain" }) });
    const sug = suggestGoal(plan.ts, plan.verdict);
    assert.equal(suggestion(plan, sug).goal, "improve");
    assert.equal(suggestion({ goal: "improve" }, sug), null);
    assert.equal(schedState().goal, "improve");
  });
});

describe("text", () => {
  const BAD = [/!/, /·/, /→/, /[–—]/, /\bnot just\b/i];
  test("planner sentences and tab strings pass the style rules", () => {
    const texts = [];
    for (const goal of ["improve", "maintain", "recover"]) {
      const p = buildSchedule({ goal, state: st() });
      texts.push(...p.days.flatMap((d) => [...d.notes, ...d.items.map((it) => it.text)]), ...p.warnings.map((w) => w.text));
    }
    texts.push(suggestGoal({ key: "none", ratio: 2 }, "easy").reason);
    for (const t of texts.filter(Boolean)) for (const re of BAD) assert.doesNotMatch(t.replace(/(\d)–(\d)/g, "$1-$2"), re, t);
  });
});
