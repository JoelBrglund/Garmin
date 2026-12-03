// Strength tab model on the synthetic summary (fixtures/schedule-summary.json, made by fetch/summarize.py) and edge cases.
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { fixtureWithSummary, summaryFixture, useData, useFixture } from "./schedule-helpers.mjs";
import { afterModel, balanceModel, freshRows, heroModel, howText, kgText, liftChoices, liftSeries, pickLift, ratioTrack, recordRows, strengthOf, volumeText } from "../src/tabs/strength/model.js";

const ST = () => summaryFixture().strength;
beforeEach(() => useFixture());

describe("units", () => {
  test("kg and tonnes by default; pounds when the profile uses statute units", () => {
    assert.equal(kgText(62.5), "62.5 kg"); assert.equal(kgText(60), "60 kg"); assert.equal(kgText(null), "–");
    assert.equal(volumeText(15812), "15.8 t");
    const d = fixtureWithSummary(); d.units = "statute"; useData(d);
    assert.equal(kgText(100), "220 lb"); assert.equal(volumeText(1000), "2,205 lb");
  });
});

describe("hero", () => {
  test("status, this week and load", () => {
    const h = heroModel(ST());
    assert.deepEqual([h.label, h.tone], ["Peaking", "good"]);
    assert.deepEqual(h.week, { sessions: "2", sets: "24", volume: "15.8 t" });
    assert.deepEqual([h.load.d7, h.load.avg, h.load.ratio], ["157", "178", 0.89]);
    assert.deepEqual(h.signals.map((s) => s.word), ["Improving", "Improving"]);
    assert.equal(h.lifts.length, 7);
    assert.deepEqual([h.lifts[0].now, h.lifts[0].before], ["69 kg", "was 64.8 kg"]);
  });
  test("ratio track: the usual band is 0.8 to 1.5 on a 0 to 2 scale, and the words say where the reading is", () => {
    assert.deepEqual(ratioTrack(0.89), { pct: 45, from: 40, to: 75, word: "in your usual range", label: "Gym load 0.89 times your average, in your usual range. Usual range 0.8 to 1.5." });
    assert.equal(ratioTrack(0.5).word, "below your usual");
    assert.equal(ratioTrack(3).pct, 100);
    assert.equal(ratioTrack(null), null);
  });
  test("a status without Hevy data still gives a calm hero", () => {
    const h = heroModel({});
    assert.deepEqual([h.label, h.reason, h.week.sessions, h.load.ratio, h.signals, h.lifts], ["No status", "", "0", null, [], []]);
  });
});

describe("muscle balance", () => {
  test("groups are sets per week (28 days / 4) in the configured order, muscles sorted with shares", () => {
    const b = balanceModel(ST());
    assert.deepEqual(b.groups.map((g) => [g.key, g.perWeek]), [["push", 18.375], ["pull", 17.25], ["legs", 16.875], ["core", 5.625]]);
    assert.equal(b.muscles[0].label, "Shoulders"); assert.equal(b.muscles[0].share, 1);
    assert.equal(b.muscles.at(-1).label, "Lower back");
    assert.equal(b.muscles.find((m) => m.key === "chest").color, "--s1");
    assert.equal(b.empty, false);
  });
  test("no lifting: empty", () => assert.equal(balanceModel({ muscle_sets_28d: { groups: { push: 0, pull: 0, legs: 0, core: 0 }, muscles: {} } }).empty, true));
  test("missing block: empty, no crash", () => assert.equal(balanceModel({}).empty, true));
});

describe("lift progress", () => {
  test("chips: lifts with two or more sessions, most sessions first, at most eight; the first is the default", () => {
    const l = liftChoices(ST());
    assert.ok(l.length >= 2 && l.length <= 8);
    assert.ok(l.every((x) => x.points.length >= 2));
    assert.deepEqual(l.map((x) => x.points.length), [...l.map((x) => x.points.length)].sort((a, b) => b - a));
    assert.equal(pickLift(l, "nope").key, l[0].key);
    assert.equal(pickLift(l, l[1].key).key, l[1].key);
    assert.equal(pickLift([], "x"), null);
    assert.equal(liftChoices({ lifts: [{ key: "a", name: "A", points: [{}] }] }).length, 0);
  });
  test("series carry the unit and a table row per session", () => {
    const lift = ST().lifts[0], s = liftSeries(lift);
    assert.equal(s.dates.length, lift.points.length);
    assert.equal(s.values[0], lift.points[0].e1rm_kg);
    assert.equal(s.best, Math.max(...lift.points.map((p) => p.e1rm_kg)));
    assert.equal(s.rows[0].set, "40 kg × 7");
    const d = fixtureWithSummary(); d.units = "statute"; useData(d);
    assert.ok(Math.abs(liftSeries(lift).values[0] - lift.points[0].e1rm_kg * 2.20462) < 1e-9);
  });
});

describe("records, after lifting, freshness", () => {
  test("records", () => {
    const r = recordRows(ST());
    assert.equal(r.length, 8);
    assert.deepEqual(r[0], { name: "Overhead Press (Barbell)", main: "57.5 kg × 6", sub: "1RM 69 kg, 30 Nov" });
    assert.deepEqual(recordRows({}), []);
  });
  test("after lifting: two groups, the measure without the condition, words better or worse, and a needs-more-data row", () => {
    const a = afterModel(ST());
    assert.deepEqual(a.map((g) => g.cond), ["After lifting", "After heavy leg days"]);
    assert.deepEqual(a[0].rows.map((r) => r.label), ["HRV", "Resting HR", "Swim efficiency"]);
    assert.deepEqual([a[0].rows[0].value, a[0].rows[0].sub, a[0].rows[0].good], ["53.4 vs 55.8 ms", "4.3% worse (48 vs 66 days)", false]);
    assert.deepEqual([a[0].rows[1].sub, a[0].rows[1].good], ["0.8% better (51 vs 69 days)", true]);
    const thin = a[1].rows[2];
    assert.equal(thin.value, null);
    assert.match(thin.sub, /^Needs more data: 0 vs 34 swims, 8 or more in each$/);
  });
  test("no difference when the means are equal", () => {
    const a = afterModel({ after_lifting: [{ label: "HRV, after lifting", unit: "ms", enough_data: true, n_after: 9, n_other: 9, mean_after: 50, mean_other: 50, diff_pct: 0, better: null, min_n: 8 }] });
    assert.equal(a[0].rows[0].sub, "No difference (9 vs 9 days)");
  });
  test("freshness words", () => {
    const f = freshRows(ST());
    assert.deepEqual(f.map((x) => [x.label, x.when, x.word]), [["Push", "Worked hard 2 days ago", "Fresh"], ["Pull", "Worked hard 2 days ago", "Fresh"], ["Legs", "Worked hard yesterday", "Recovering"], ["Core", "Worked hard yesterday", "Recovering"]]);
    assert.equal(freshRows({ freshness: [{ key: "push", label: "Push", days_since: null, fresh: true }, { key: "pull", label: "Pull", days_since: 0, fresh: false }] })[0].when, "No hard sets logged yet");
    assert.equal(freshRows({ freshness: [{ key: "pull", label: "Pull", days_since: 0, fresh: false }] })[0].when, "Worked hard today");
  });
});

describe("source and text", () => {
  test("strengthOf is null without a summary or without the block", () => {
    assert.equal(strengthOf(null), null); assert.equal(strengthOf({}), null);
    assert.equal(strengthOf({ summary: { strength: null } }), null);
    assert.ok(strengthOf(fixtureWithSummary()));
  });
  test("sentences have no exclamation marks, middle dots, arrows or dashes", () => {
    const all = [...howText(), ...heroModel(ST()).signals.map((s) => s.detail), heroModel(ST()).reason, ...afterModel(ST()).flatMap((g) => g.rows.map((r) => r.sub))];
    for (const t of all) assert.doesNotMatch(t, /[!·→—]/, t);
  });
});
