// Training tab, fitness side: verdict, glance tiles, load, fitness series, spark geometry, copy rules. Pure logic on the synthetic fixture and edge cases.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fixture, tinyData, useData } from "./helpers.mjs";
import { ageRows, fitnessFolds, fitnessSeries, glanceTiles, loadModel, ratioWord, trendView, verdictModel } from "../src/tabs/training/model.js";
import { sparkGeometry } from "../src/tabs/training/spark.js";

const SUM = JSON.parse(readFileSync(fileURLToPath(new URL("./fixtures/training-summary.json", import.meta.url)), "utf8"));
const full = () => { const d = fixture(); d.summary = structuredClone(SUM); useData(d); return d; };

describe("verdictModel", () => {
  test("status word, reason and signal counts", () => {
    const v = verdictModel(SUM);
    assert.equal(v.label, "Maintaining");
    assert.match(v.reason, /normal range/);
    assert.deepEqual(v.counts, { n: 5, up: 2, flat: 2, down: 1 });
    assert.equal(v.line, "2 of 5 signals improving, 2 steady, 1 slipping.");
    assert.equal(v.signals.find((x) => x.key === "swimVo2").word, "Slipping");
    assert.equal(v.signals.find((x) => x.key === "hrv").level, "good");
  });
  test("missing status gives null; no signals gives no count line", () => {
    assert.equal(verdictModel(null), null);
    assert.equal(verdictModel({ training: { status: null } }), null);
    const v = verdictModel({ training: { status: { key: "none", label: "No status", tone: "", reason: "Needs data.", signals: [] } } });
    assert.equal(v.line, "");
    assert.equal(v.level, "");
  });
});

describe("trendView", () => {
  test("words instead of arrows", () => {
    assert.deepEqual(trendView({ diff: 2.53, verdict: "up" }, 1), { word: "Up 2.5", level: "good", rest: "on the previous 4 weeks" });
    assert.equal(trendView({ diff: -1.25, verdict: "down" }, 1).word, "Down 1.3");
    assert.equal(trendView({ diff: 0.073, verdict: "up" }, 2).word, "Up 0.07");
    assert.deepEqual(trendView({ diff: 0.1, verdict: "flat" }), { word: "Steady", level: "", rest: "against the previous 4 weeks" });
    assert.equal(trendView(null).rest, "No trend yet");
  });
});

describe("glanceTiles", () => {
  test("the full fixture gives seven tiles in a fixed order, each with a value", () => {
    const t = glanceTiles(full());
    assert.deepEqual(t.map((x) => x.id), ["tr-run-vo2", "tr-swim-vo2", "tr-eff", "tr-swim-pace", "tr-load", "tr-age", "tr-weight"]);
    t.forEach((x) => { assert.ok(x.value && x.value !== "–", x.id); assert.ok(x.unit, x.id); });
    assert.equal(t[0].value, "51.9");
    assert.equal(t[0].trend.word, "Up 2.5");
    assert.equal(t[0].notes.includes("Estimate"), false); // "Estimate" lives on the verdict line only
    assert.equal(t[1].notes.includes("25 m pool"), true);
    assert.equal(t[3].unit, "/100 m");
    assert.match(t[5].notes[0], /2\.6 years younger than your actual age of 34/);
    assert.match(t[6].notes[0], /^Down 0\.3 kg in 30 days$/);
  });
  test("a tile exists only with data", () => {
    const d = full();
    d.summary.fitness.weight = null;
    d.days.forEach((x) => { delete x.weightKg; });
    d.summary.fitness.vo2_swim = null;
    d.activities = d.activities.filter((a) => !/swim/.test(a.type));
    const ids = glanceTiles(d).map((x) => x.id);
    assert.deepEqual(ids, ["tr-run-vo2", "tr-eff", "tr-load", "tr-age"]);
  });
  test("no summary, no activities, no days: no tiles and no throw", () => {
    assert.deepEqual(glanceTiles(null), []);
    assert.deepEqual(glanceTiles(tinyData()), []);
    assert.deepEqual(glanceTiles({ ...tinyData(), summary: { fitness: null, training: null, activities: null } }), []);
  });
  test("weight falls back to the raw readings when the summary has none", () => {
    const d = useData(tinyData({ days: [{ date: "2026-11-01", weightKg: 80 }, { date: "2026-11-20", weightKg: 79.4 }] }));
    const t = glanceTiles(d);
    assert.equal(t.length, 1);
    assert.equal(t[0].value, "79.4");
    assert.deepEqual(t[0].notes, []);
  });
  test("an all-zero load week gives no load tile", () => {
    const d = useData(tinyData({ summary: { activities: { weeks: [{ week_start: "2026-11-23", load: 0 }] }, training: { load: { total_7d: 0 } } } }));
    assert.deepEqual(glanceTiles(d), []);
  });
  test("a stale value says when it is from", () => {
    const d = full();
    d.summary.fitness.vo2_run.stale = true;
    assert.equal(glanceTiles(d)[0].notes[0], "As of 21 Nov");
  });
  test("statute units change weight and swim pace", () => {
    const d = full(); d.units = "statute"; useData(d);
    const t = glanceTiles(d);
    assert.equal(t.find((x) => x.id === "tr-weight").unit, "lb");
    assert.equal(t.find((x) => x.id === "tr-swim-pace").unit, "/100 yd");
    useData(fixture());
  });
});

describe("loadModel", () => {
  test("numbers, ratio word, types and focus", () => {
    const l = loadModel(SUM);
    assert.equal(l.last7, "537");
    assert.equal(l.avgCardio, "462");
    assert.equal(l.ratioText, "0.84×");
    assert.equal(l.word.text, "Close to your average");
    assert.equal(l.types[0].label, "Lap swimming");
    assert.equal(l.types[0].color, "--act-swim");
    assert.equal(l.focus.length, 3);
    assert.equal(l.focus[1].text, "Above the usual range of 25 to 50%");
    assert.equal(l.focus[2].text, "Below the usual range of 5 to 20%");
  });
  test("ratio words and empty input", () => {
    assert.equal(ratioWord(0.5).text, "Lighter than your average");
    assert.equal(ratioWord(1.8).level, "warning");
    assert.equal(ratioWord(null), null);
    assert.equal(loadModel(null), null);
    const e = loadModel({ training: { load: {}, focus_28d: { total: 0, parts: [] }, cardio_load_by_type_28d: {} } });
    assert.equal(e.hasAny, false);
    assert.equal(e.focus, null);
    assert.deepEqual(e.types, []);
  });
});

describe("fitness series and folds", () => {
  test("the range filters the points; a short range can be empty", () => {
    const d = full();
    const long = fitnessSeries(d, 365), short = fitnessSeries(d, 30);
    assert.ok(long.run.n >= short.run.n && long.run.n > 0);
    assert.equal(long.run.dates.length, long.run.line.length);
    assert.ok(short.run.dates.every((x) => x >= short.from));
    assert.ok(fitnessSeries(d, 90).swimPace.n > 0);
  });
  test("swim pools with under three swims in view are dropped when another pool has enough", () => {
    const d = tinyData({ summary: { as_of: "2026-12-02", fitness: { vo2_swim: { value: 40, points: [
      ...[1, 2, 3].map((i) => ({ date: `2026-11-0${i}`, value: 40, line: 40, pool_m: 25 })), { date: "2026-11-05", value: 38, line: 38, pool_m: 50 }] } } } });
    const s = fitnessSeries(d, 90).swimVo2;
    assert.deepEqual(s.pools.map((p) => p.pool), [25]);
    assert.equal(s.n, 3);
  });
  test("missing data everywhere gives empty series and no folds", () => {
    const s = fitnessSeries(tinyData(), 30);
    assert.equal(s.run.n + s.eff.n + s.swimVo2.n + s.swimPace.n + s.weight.n, 0);
    assert.equal(Object.values(fitnessFolds(tinyData())).some(Boolean), false);
    assert.equal(Object.values(fitnessFolds(null)).some(Boolean), false);
    assert.equal(fitnessSeries(null, 30).run.n, 0);
  });
  test("fitness age rows skip what is missing", () => {
    assert.deepEqual(ageRows(null), []);
    assert.deepEqual(ageRows({ fitness_age: 30, actual_age: 34 }), [["Actual age", "34 years"]]);
    assert.ok(ageRows(SUM.fitness.fitness_age).some(([k, v]) => k === "BMI" && /target 23\.4/.test(v)));
  });
});

describe("sparkGeometry", () => {
  test("null without numbers; a point has no line; a gap splits the line", () => {
    assert.equal(sparkGeometry([]), null);
    assert.equal(sparkGeometry([null, NaN]), null);
    const one = sparkGeometry([5]);
    assert.equal(one.line, ""); assert.deepEqual(one.last, { x: 50, y: 50 });
    const gap = sparkGeometry([1, 2, null, 3, 4]);
    assert.equal((gap.line.match(/M/g) || []).length, 2);
    assert.equal(gap.latest, 4);
  });
  test("a flat series sits in the middle; the highest value is near the top", () => {
    assert.equal(sparkGeometry([3, 3, 3]).last.y, 50);
    const g = sparkGeometry([1, 5]);
    assert.ok(g.last.y < 20 && g.last.x === 100);
  });
});

describe("copy rules", () => {
  test("no banned punctuation or words in the written notes or generated sentences", () => {
    const l = loadModel(SUM);
    const all = [verdictModel(SUM).line, ...l.focus.map((p) => p.text), ...glanceTiles(full()).flatMap((t) => [...t.notes, t.trend?.word || "", t.trend?.rest || ""])].join("\n");
    assert.doesNotMatch(all, /[!→·—]|not just|NaN|undefined/);
  });
});

test("readiness: under the band Ready, inside Building, above Overdoing it, no ratio null", async () => {
  const { readiness } = await import("../src/tabs/training/model.js");
  assert.equal(readiness(0.5).text, "Ready"); assert.equal(readiness(1).text, "Building"); assert.equal(readiness(1.8).level, "warning"); assert.equal(readiness(null), null);
});

test("sparkGeometry: minSpan keeps small wobbles small and centred", () => {
  assert.equal(sparkGeometry([9, 10, 11], { pad: 0, minSpan: 4 }).line, "M0,75L50,50L100,25");
});
