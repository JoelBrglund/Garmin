// Characterisation tests for site/js/hevy.js (strength / Hevy calculations). No DOM.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { TODAY, act, dayPlus, makeDays, tinyData, useData } from "./helpers.mjs";
import * as H from "../../site/js/hevy.js";
import { DATA } from "../../site/js/state.js";
import { HV } from "../../site/js/config.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const TPL = {
  bench: { title: "Bench Press", primary: "chest", secondary: ["triceps", "shoulders"] },
  squat: { title: "Squat", primary: "quadriceps", secondary: ["glutes"] },
  row: { title: "Row", primary: "lats", secondary: [] },
};
const set = (kg, reps, type = "normal") => ({ type, kg, reps });
// A Hevy workout `age` days before TODAY (12:00 UTC), one hour long.
const hw = (id, age, exercises) => {
  const d = dayPlus(TODAY, -age);
  return { id, title: id, start: `${d}T12:00:00Z`, end: `${d}T13:00:00Z`, exercises };
};
const ex = (templateId, sets, title = templateId) => ({ templateId, title, sets });
const withHevy = (workouts, activities = [], days = makeDays(60, () => ({ rhr: 50 }))) =>
  useData(tinyData({ days, activities, hevy: { workouts, templates: TPL } }));
const strengthAct = (age, over = {}) => act(age, { type: "strength_training", startTimeGMT: `${dayPlus(TODAY, -age)} 12:05:00`, beginTimestamp: Date.parse(`${dayPlus(TODAY, -age)}T12:05:00Z`), duration: 3000, activityTrainingLoad: 30, ...over });

describe("sets, volume and load", () => {
  test("hevyStats counts only hard sets (warm-ups and empty sets excluded)", () => {
    const w = hw("a", 1, [ex("bench", [set(60, 10, "warmup"), set(100, 5), set(100, 5, "failure"), set(0, 0), set(80, 8, "dropset")]), ex("row", [set(50, 10, "warmup")])]);
    withHevy([w]);
    assert.deepEqual(H.hevyStats(w), { sets: 3, volume: 100 * 5 + 100 * 5 + 80 * 8, exercises: 1 });
  });
  test("hevyLoad = hard sets x HV.loadPerSet", () => {
    const w = hw("a", 1, [ex("bench", [set(100, 5), set(100, 5)]), ex("row", [set(50, 10)])]);
    withHevy([w]);
    assert.equal(H.hevyLoad(w), 3 * HV.loadPerSet);
  });
  test("a bodyweight set (0 kg, reps > 0) counts as hard", () => {
    const w = hw("a", 1, [ex("row", [set(0, 12)])]);
    withHevy([w]);
    assert.equal(H.hevyStats(w).sets, 1);
  });
  test("muscleSets / groupSets: primary 1, secondary 0.5 per hard set", () => {
    const w = hw("a", 1, [ex("bench", [set(100, 5), set(100, 5)]), ex("squat", [set(100, 5, "warmup"), set(120, 5)])]);
    withHevy([w]);
    assert.deepEqual(H.muscleSets(w), { chest: 2, triceps: 1, shoulders: 1, quadriceps: 1, glutes: 0.5 });
    assert.deepEqual(H.groupSets(w), { push: 4, pull: 0, legs: 1.5, core: 0 });
  });
  test("an exercise whose template is unknown adds no muscle sets", () => {
    const w = hw("a", 1, [ex("mystery", [set(10, 10)])]);
    withHevy([w]);
    assert.deepEqual(H.muscleSets(w), {});
  });
  test("formatting: kg with/without decimals, imperial, volume in tonnes", () => {
    withHevy([]);
    assert.equal(H.lift(100), "100 kg");
    assert.equal(H.lift(42.5), "42.5 kg");
    assert.equal(H.lift(null), "–");
    assert.equal(H.volText(12500), "12.5 t");
    assert.equal(H.exName({ templateId: "bench", title: "x" }), "Bench Press");
    assert.equal(H.exName({ templateId: "nope", title: "My lift" }), "My lift");
    assert.equal(H.exName({ templateId: "nope" }), "Exercise");
    DATA.units = "statute";
    assert.equal(H.lift(100), "220 lb");
    assert.equal(H.volText(1000), "2,205 lb");
  });
  test("hevyDate uses the profile time zone", () => {
    withHevy([]);
    assert.equal(H.hevyDate({ start: "2026-12-01T23:30:00Z" }), "2026-12-02"); // Stockholm is UTC+1
  });
});

describe("linking Hevy workouts to Garmin sessions", () => {
  test("a Hevy workout overlapping a Garmin strength session is linked to it, once", () => {
    const w1 = hw("w1", 1, [ex("bench", [set(100, 5)])]);
    withHevy([w1], [strengthAct(1)]);
    assert.equal(DATA.activities[0].hevy.id, "w1");
    assert.equal(w1.matched, true);
  });
  test("within the +/-45 min slack it still matches; far away it does not", () => {
    const w = hw("w", 1, [ex("bench", [set(100, 5)])]);
    // Garmin session ends 30 min before the Hevy workout starts (inside the 45 min slack)
    withHevy([w], [strengthAct(1, { beginTimestamp: Date.parse(`${dayPlus(TODAY, -1)}T10:30:00Z`), duration: 3600 })]);
    assert.ok(DATA.activities[0].hevy);
    withHevy([hw("w", 1, [ex("bench", [set(100, 5)])])], [strengthAct(1, { beginTimestamp: Date.parse(`${dayPlus(TODAY, -1)}T08:00:00Z`), duration: 3600 })]);
    assert.equal(DATA.activities[0].hevy, undefined);
  });
  test("one Hevy workout is never linked to two Garmin sessions", () => {
    withHevy([hw("w", 1, [ex("bench", [set(100, 5)])])], [strengthAct(1), strengthAct(1, { beginTimestamp: Date.parse(`${dayPlus(TODAY, -1)}T12:20:00Z`) })]);
    assert.equal(DATA.activities.filter((a) => a.hevy).length, 1);
  });
  test("linking again starts from scratch (stale links are removed)", () => {
    withHevy([hw("w", 1, [ex("bench", [set(100, 5)])])], [strengthAct(1)]);
    DATA.hevy.workouts = [];
    H.linkHevy();
    assert.equal(DATA.activities[0].hevy, undefined);
  });
  test("without Hevy data linkHevy only clears links", () => {
    useData(tinyData({ activities: [{ ...strengthAct(1), hevy: { id: "x" } }] }));
    H.linkHevy();
    assert.equal(DATA.activities[0].hevy, undefined);
  });
  test("strengthEvents: linked sessions use the larger of Garmin load and gym load; unmatched Hevy workouts still count", () => {
    const small = hw("small", 1, [ex("bench", [set(100, 5)])]); // gym load 4
    const big = hw("big", 3, [ex("bench", [set(100, 5), set(100, 5), set(100, 5), set(100, 5), set(100, 5), set(100, 5), set(100, 5), set(100, 5), set(100, 5), set(100, 5)])]); // gym load 40
    const lonely = hw("lonely", 6, [ex("row", [set(50, 10), set(50, 10)])]); // no Garmin session: load 8
    withHevy([small, big, lonely], [strengthAct(1, { activityTrainingLoad: 30 }), strengthAct(3, { activityTrainingLoad: 10 })]);
    const ev = H.strengthEvents();
    assert.deepEqual(ev.map((e) => [e.date, e.load]), [[dayPlus(TODAY, -6), 8], [dayPlus(TODAY, -3), 40], [dayPlus(TODAY, -1), 30]]);
    assert.deepEqual(ev.map((e) => !!e.a), [false, true, true]);
    assert.ok(ev.every((e, i) => i === 0 || ev[i - 1].date <= e.date), "oldest first");
  });
  test("loadEvents = cardio at Garmin load + lifting at effective load", () => {
    withHevy([hw("w", 1, [ex("bench", [set(100, 5)])])], [act(2, { activityTrainingLoad: 77 }), strengthAct(1, { activityTrainingLoad: 30 })]);
    assert.deepEqual(H.loadEvents().map((e) => e.load).sort((a, b) => a - b), [30, 77]);
  });
});

describe("lift history, personal records, freshness", () => {
  test("liftHistory: best estimated 1RM per lift per session (Epley, reps <= 12), oldest first", () => {
    const w1 = hw("w1", 20, [ex("bench", [set(100, 5), set(90, 10), set(50, 20)])]);
    const w2 = hw("w2", 10, [ex("bench", [set(105, 5)])]);
    withHevy([w2, w1]);
    const h = H.liftHistory();
    assert.equal(h.length, 1);
    assert.equal(h[0].name, "Bench Press");
    close(h[0].points[0].e1rm, Math.max(100 * (1 + 5 / 30), 90 * (1 + 10 / 30))); // 120 vs 120: equal; the 20-rep set is ignored
    close(h[0].points[1].e1rm, 105 * (1 + 5 / 30));
    assert.deepEqual(h[0].points.map((p) => p.date), [dayPlus(TODAY, -20), dayPlus(TODAY, -10)]);
    assert.deepEqual(h[0].points[0].top, { kg: 100, reps: 5 });
  });
  test("a lift with only high-rep sets has no 1RM point", () => {
    withHevy([hw("w", 5, [ex("row", [set(50, 20)])])]);
    assert.deepEqual(H.liftHistory(), []);
  });
  test("recentPRs: only sessions that beat everything before them; newest first", () => {
    withHevy([hw("a", 30, [ex("bench", [set(100, 5)])]), hw("b", 20, [ex("bench", [set(90, 5)])]), hw("c", 10, [ex("bench", [set(110, 5)])])]);
    const pr = H.recentPRs();
    assert.equal(pr.length, 1);
    assert.equal(pr[0].date, dayPlus(TODAY, -10));
    assert.equal(pr[0].name, "Bench Press");
  });
  test("freshness: a group worked with >= 4 hard sets is 'not fresh' for 2 days", () => {
    withHevy([hw("w", 1, [ex("row", [set(50, 10), set(50, 10), set(50, 10), set(50, 10)])])]);
    const f = Object.fromEntries(H.freshness(TODAY).map((x) => [x.key, x]));
    assert.equal(f.pull.fresh, false);
    assert.equal(f.pull.text, "worked hard 1 day ago");
    assert.equal(f.push.fresh, true);
    assert.equal(f.push.text, "not trained recently");
    assert.equal(H.freshness(dayPlus(TODAY, 1)).find((x) => x.key === "pull").fresh, true);
    assert.equal(H.freshness(dayPlus(TODAY, -1)).find((x) => x.key === "pull").text, "worked hard today");
  });
  test("freshness without Hevy data: everything fresh", () => {
    useData(tinyData());
    assert.ok(H.freshness(TODAY).every((x) => x.fresh && x.days === null));
  });
});

describe("gymStatus", () => {
  test("no Hevy data -> 'Needs Hevy'", () => {
    useData(tinyData({ days: makeDays(40, () => ({ rhr: 50 })) }));
    const g = H.gymStatus(TODAY);
    assert.equal(g.key, "none");
    assert.equal(g.label, "Needs Hevy");
  });
  test("too little logged lifting -> 'No status'", () => {
    withHevy([hw("w", 3, [ex("bench", [set(100, 5)])])]);
    const g = H.gymStatus(TODAY);
    assert.equal(g.label, "No status");
    assert.match(g.reason, /Needs at least 28 days of logged lifting and 6 sessions/);
  });
  test("fixture golden values (pins current behaviour)", () => {
    useData();
    const g = H.gymStatus();
    assert.equal(g.key, "peaking");
    assert.equal(g.trend, "up");
    assert.equal(g.sessions, 13);
    close(g.load7, 157.1, 1e-6);
    close(g.chronic, 177.475, 1e-6);
    close(g.ratio, 157.1 / 177.475, 1e-9);
    assert.deepEqual(g.signals.map((s) => [s.key, s.weight, s.verdict]), [["lifts", 2, "up"], ["volume", 1, "up"]]);
    assert.equal(g.lifts.length, 7);
  });
  test("ratio is this week's gym load over the 4-week weekly average, and a status follows its thresholds", () => {
    // 28 days of logged lifting (first workout 35 days ago), 9 sessions in the last 4 weeks (ages 27..1), each 5 sets = load 20
    const ws = [35, 27, 24, 21, 18, 15, 12, 9, 6, 1].map((age, i) => hw(`w${i}`, age, [ex("bench", [set(100, 5), set(100, 5), set(100, 5), set(100, 5), set(100, 5)])]));
    withHevy(ws);
    const g = H.gymStatus(TODAY);
    close(g.load7, 40); // ages 6 and 1
    close(g.chronic, (20 * 9) / 4); // ages 1..27 -> 9 sessions in 0-28 days
    close(g.ratio, 40 / 45);
    assert.equal(g.sessions, 9);
    assert.equal(g.trend, null); // only one repeated-lift signal is possible here, so no trend...
    assert.match(g.reason, /Not enough repeated lifts/); // ...and so no status
  });
  test("a very heavy week is Overreaching (ratio above GS.over)", () => {
    const heavy = (id, age) => hw(id, age, [ex("bench", Array.from({ length: 12 }, () => set(100, 5)))]);
    const light = (id, age) => hw(id, age, [ex("bench", [set(100, 5)])]);
    withHevy([light("a", 35), light("b", 27), light("c", 24), light("d", 21), light("e", 18), light("f", 15), light("g", 12), light("h", 9), heavy("i", 3), heavy("j", 1)]);
    const g = H.gymStatus(TODAY);
    assert.ok(g.ratio > 2);
    assert.equal(g.key, "overreaching");
  });
});

describe("strengthSwimLink", () => {
  test("fixture: four metrics x two splits, each with means only when both groups have >= 8 values", () => {
    useData();
    const s = H.strengthSwimLink();
    assert.equal(s.length, 6);
    s.forEach((x) => { assert.equal(x.ok, x.a.length >= HV.pairMinN && x.b.length >= HV.pairMinN); });
    assert.ok(s.some((x) => x.ok));
    assert.deepEqual(s.map((x) => x.label.split(",")[0]), ["HRV", "Resting HR", "Swim efficiency", "HRV", "Resting HR", "Swim efficiency"]);
  });
});
