// Training tab, activity side: row numbers per sport, week groups, filters, weekly hours, the detail sheet. Plus the glance grid CSS rules.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fixture, tinyData, useData } from "./helpers.mjs";
import { filterActs, groupByWeek, keyStats, periodTotals, rowModel, sheetModel, statsOf, typeCounts, weekLabel, weeklyHours, weeklyLoad, zoneRows } from "../src/tabs/training/log-model.js";

const read = (f) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), "utf8");
const SUM = JSON.parse(read("./fixtures/training-summary.json"));
const data = () => { const d = fixture(); d.summary = structuredClone(SUM); return useData(d); };
const byName = (d, name) => d.activities.find((a) => a.activityName === name);
const labels = (list) => list.map((c) => c.label);

describe("keyStats per sport", () => {
  test("run: distance, time, pace, heart rate", () => {
    const d = data(); const a = byName(d, "Stockholm Running");
    const k = keyStats(a, d.summary.activities.stats);
    assert.deepEqual(labels(k), ["Distance", "Time", "Pace", "Heart rate"]);
    assert.equal(k[0].value, "7.61"); assert.equal(k[0].unit, "km");
    assert.equal(k[2].value, "5:32"); assert.equal(k[2].unit, "/km");
  });
  test("swim: distance, time, pace per 100 m (unit in the label), SWOLF", () => {
    const d = data(); const a = byName(d, "Pool Swim");
    const k = keyStats(a, d.summary.activities.stats);
    assert.deepEqual(labels(k), ["Distance", "Time", "Pace /100 m", "SWOLF"]);
    assert.equal(k[2].value, "2:00");
  });
  test("strength with Hevy: time, exercises, hard sets, volume", () => {
    const d = data(); const a = byName(d, "Lower Body");
    assert.deepEqual(labels(keyStats(a, d.summary.activities.stats)), ["Time", "Exercises", "Hard sets", "Volume"]);
  });
  test("climbing: time, heart rate, load, aerobic effect; cycling: speed", () => {
    const d = data();
    assert.deepEqual(labels(keyStats(byName(d, "Climbing"), d.summary.activities.stats)), ["Time", "Heart rate", "Training load", "Aerobic effect"]);
    assert.deepEqual(labels(keyStats(byName(d, "Indoor Cycling"), d.summary.activities.stats)), ["Distance", "Time", "Speed", "Heart rate"]);
  });
  test("without a summary the same numbers come from the raw activity", () => {
    const d = data(); const a = byName(d, "Stockholm Running");
    assert.deepEqual(keyStats(a, null), keyStats(a, d.summary.activities.stats));
    assert.equal(statsOf(a, null).kind, "run");
    assert.equal(keyStats(byName(d, "Pool Swim"), null)[2].value, "2:00");
  });
  test("garmin strength without Hevy shows sets and reps; an empty activity shows only what exists", () => {
    data();
    const g = { activityId: 1, type: "strength_training", startTimeLocal: "2026-12-01 06:30:00", duration: 3000, totalSets: 15, totalReps: 117, averageHR: 117 };
    assert.deepEqual(labels(keyStats(g, null)), ["Time", "Sets", "Reps", "Heart rate"]);
    assert.deepEqual(keyStats({ activityId: 2, type: "yoga", startTimeLocal: "2026-12-01 06:30:00" }, null), []);
  });
});

describe("log structure", () => {
  test("rows carry name, day and time, place and sport type", () => {
    const d = data(); const r = rowModel(byName(d, "Pool Swim"), d.summary.activities.stats);
    assert.equal(r.when, "Tue 1 Dec, 17:30");
    assert.equal(r.meta, "Lap swimming, Local pool");
    const same = rowModel({ activityId: 3, type: "walking", activityName: "Walking", startTimeLocal: "2026-12-01 10:00:00" }, null);
    assert.equal(same.meta, "");
  });
  test("weeks: this week, last week, then date ranges, newest first with totals", () => {
    const d = data(); const g = groupByWeek(d.activities);
    assert.equal(g[0].label, "This week"); assert.equal(g[1].label, "Last week"); assert.equal(g[2].label, "16 Nov to 22 Nov");
    assert.equal(g[0].count, 4);
    assert.ok(g.every((w, i) => i === 0 || w.monday < g[i - 1].monday));
    assert.equal(g.reduce((t, w) => t + w.count, 0), d.activities.length);
    assert.equal(weekLabel("2026-11-30"), "This week");
  });
  test("filter chips are counted and sorted; the filter keeps one type", () => {
    const d = data(); const c = typeCounts(d.activities);
    assert.equal(c[0].type, "strength_training"); assert.equal(c[0].count, 50);
    assert.equal(c.reduce((t, x) => t + x.count, 0), d.activities.length);
    assert.equal(filterActs(d.activities, "lap_swimming").length, 34);
    assert.equal(filterActs(d.activities, "all").length, d.activities.length);
  });
  test("totals for this week and the last 28 days", () => {
    const t = periodTotals(data().activities);
    assert.equal(t.week.workouts, 4);
    assert.ok(t.month.workouts > t.week.workouts);
  });
  test("empty and missing input", () => {
    data();
    assert.deepEqual(groupByWeek([]), []); assert.deepEqual(groupByWeek(null), []);
    assert.deepEqual(typeCounts(null), []);
    assert.equal(periodTotals([]).week.workouts, 0);
  });
});

describe("weekly series", () => {
  test("hours come from summary.weeks, by sport through by_type", () => {
    const d = data();
    const all = weeklyHours(d.summary, d.activities, "all", 12);
    assert.equal(all.length, 12); assert.equal(all[11].date, "2026-11-30");
    assert.ok(Math.abs(all[11].hours - 16763 / 3600) < 0.01);
    const swim = weeklyHours(d.summary, d.activities, "lap_swimming", 12);
    assert.ok(Math.abs(swim[11].hours - 4422 / 3600) < 0.01);
  });
  test("without a summary the weeks are worked out from the raw activities and agree", () => {
    const d = data();
    const a = weeklyHours(d.summary, d.activities, "all", 6), b = weeklyHours(null, d.activities, "all", 6);
    assert.deepEqual(b.map((x) => x.date), a.map((x) => x.date));
    b.forEach((x, i) => assert.ok(Math.abs(x.hours - a[i].hours) < 0.01, x.date));
    const la = weeklyLoad(d.summary, d.activities, 6), lb = weeklyLoad(null, d.activities, 6);
    lb.forEach((x, i) => assert.ok(Math.abs(x.load - la[i].load) < 1, x.date));
  });
  test("no activities gives zero-filled weeks", () => {
    useData(tinyData());
    assert.ok(weeklyHours(null, [], "all", 4).every((w) => w.hours === 0));
  });
});

describe("detail sheet", () => {
  test("zones: time, share and bpm range", () => {
    const d = data(); const z = zoneRows(byName(d, "Stockholm Running"), "hrTimeInZone_", d.hrZones);
    assert.equal(z.length, 5); assert.equal(z[2].time, "25:00"); assert.equal(z[2].percent, "48%"); assert.equal(z[2].range, "137 to 150 bpm");
    assert.ok(Math.abs(z.reduce((t, x) => t + x.share, 0) - 1) < 1e-9);
    assert.equal(zoneRows({}, "hrTimeInZone_"), null);
  });
  test("a run has heart rate zones, splits and form; the key numbers lead", () => {
    const d = data(); const m = sheetModel(byName(d, "Stockholm Running"), d.summary.activities.stats, d);
    const titles = m.sections.map((s) => s.title);
    assert.ok(["Heart rate", "Training effect", "Overview", "Running form and power", "Elevation and temperature", "Fastest splits"].every((t) => titles.includes(t)), titles.join());
    assert.equal(m.sections.find((s) => s.title === "Heart rate").zones.length, 5);
    assert.deepEqual(m.sections.find((s) => s.title === "Fastest splits").rows[0], ["1 km", "5:02"]);
    assert.equal(m.key.length, 4);
    assert.equal(m.strength, null);
  });
  test("strength from Hevy lists exercises set by set; warm-ups are marked", () => {
    const d = data(); const m = sheetModel(byName(d, "Lower Body"), d.summary.activities.stats, d);
    assert.equal(m.strength.source, "hevy");
    assert.ok(m.strength.exercises.length >= 3);
    assert.ok(m.strength.exercises[0].sets.some((s) => s.warmup));
    assert.match(m.strength.exercises[0].sets[1].text, /\d+(\.\d)? kg × \d+/);
  });
  test("strength without a Hevy link falls back to Garmin's summary", () => {
    const d = data(); delete d.hevy;
    const st = structuredClone(d.summary.activities.stats); Object.values(st).forEach((x) => { x.hevy = null; });
    const m = sheetModel(byName(d, "Lower Body"), st, d);
    assert.equal(m.strength.source, "garmin");
    assert.equal(m.strength.exercises[0].name, "Squat");
    assert.deepEqual(m.strength.exercises[0].sets[0].text, "3 sets, 34 reps");
  });
  test("a swim shows swimming rows; fields shown nowhere else go to 'More details'; nothing prints NaN", () => {
    const d = data(); const m = sheetModel(byName(d, "Pool Swim"), d.summary.activities.stats, d);
    assert.ok(m.sections.some((s) => s.title === "Swimming" && s.rows.some(([k, v]) => k === "SWOLF" && v === "38")));
    const extra = { ...byName(d, "Pool Swim"), someNewField: 12.345, oddText: "x" };
    const m2 = sheetModel(extra, d.summary.activities.stats, d);
    assert.deepEqual(m2.other.map(([k]) => k), ["Calories", "Some new field", "Odd text"]);
    assert.doesNotMatch(JSON.stringify(m), /NaN|undefined/);
  });
  test("a bare activity gives a sheet without sections and without a throw", () => {
    data();
    const m = sheetModel({ activityId: 9, type: "yoga", startTimeLocal: "2026-12-01 06:30:00" }, null, { days: [] });
    assert.deepEqual(m.sections, []); assert.deepEqual(m.key, []); assert.equal(m.strength, null);
  });
});

describe("glance grid CSS", () => {
  const css = read("../src/tabs/training/Glance.module.css");
  test("explicit columns by card width, and the last tile spans the rest of its row", () => {
    assert.match(css, /@container \(min-width: 340px\)[^@]*repeat\(2,[^@]*:last-child:nth-child\(odd\) \{ grid-column: 1 \/ -1; \}/);
    assert.match(css, /@container \(min-width: 560px\)[^@]*repeat\(3,[^@]*nth-child\(3n \+ 1\) \{ grid-column: 1 \/ -1; \}[^@]*nth-child\(3n \+ 2\) \{ grid-column: span 2; \}/);
    assert.match(css, /@container \(min-width: 800px\)[^@]*repeat\(4,[^@]*nth-child\(4n \+ 1\) \{ grid-column: 1 \/ -1; \}[^@]*nth-child\(4n \+ 2\) \{ grid-column: span 3; \}[^@]*nth-child\(4n \+ 3\) \{ grid-column: span 2; \}/);
    assert.doesNotMatch(css, /auto-fit|auto-fill/);
  });
  test("a simulated grid for 1 to 7 tiles has no hole at every column count", () => {
    // the span the CSS gives the last tile, by column count and tile count
    const lastSpan = (cols, n) => (cols === 2 ? (n % 2 ? 2 : 1) : cols === 3 ? (n % 3 === 1 ? 3 : n % 3 === 2 ? 2 : 1) : n % 4 === 1 ? 4 : n % 4 === 2 ? 3 : n % 4 === 3 ? 2 : 1);
    for (const cols of [2, 3, 4]) for (let n = 1; n <= 7; n++) {
      const before = (n - 1) % cols; // tiles already in the last row (one cell each)
      assert.equal(before + lastSpan(cols, n), cols, `${n} tiles in ${cols} columns fill the row`);
    }
  });
});
