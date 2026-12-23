// Characterisation tests for the old js/util.js (pure helpers; the DOM is never touched).
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { TODAY, tinyData, useData } from "./helpers.mjs";
import { setData } from "../src/lib/state.js";
import * as U from "../src/lib/util.js";

beforeEach(() => { useData(tinyData()); });

describe("esc", () => {
  test("escapes & < > \" '", () => {
    assert.equal(U.esc(`<script>alert("x") & 'y'</script>`), "&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;");
  });
  test("an already-escaped entity is escaped again (no double-decode)", () => {
    assert.equal(U.esc("&amp;"), "&amp;amp;");
  });
  test("null, undefined become an empty string; numbers and booleans become text", () => {
    assert.equal(U.esc(null), "");
    assert.equal(U.esc(undefined), "");
    assert.equal(U.esc(0), "0");
    assert.equal(U.esc(12.5), "12.5");
    assert.equal(U.esc(false), "false");
  });
  test("plain text is untouched", () => assert.equal(U.esc("Lap swimming 1,500 m"), "Lap swimming 1,500 m"));
});

describe("numbers and formatting", () => {
  test("nz is false only for null, undefined and NaN", () => {
    assert.deepEqual([null, undefined, NaN, 0, "", false].map(U.nz), [false, false, false, true, true, true]);
  });
  test("num uses en-GB grouping and fixed decimals; missing = dash", () => {
    assert.equal(U.num(1234.5), "1,235");
    assert.equal(U.num(1234.5, 1), "1,234.5");
    assert.equal(U.num(2, 2), "2.00");
    assert.equal(U.num(null), "–");
    assert.equal(U.num(NaN), "–");
  });
  test("pad2", () => assert.equal(U.pad2(5) + U.pad2(12), "0512"));
  test("humanize", () => {
    assert.equal(U.humanize("lap_swimming"), "Lap swimming");
    assert.equal(U.humanize("hrv_status_2"), "HRV status");
    assert.equal(U.humanize("bb_charged"), "Body Battery charged");
    assert.equal(U.humanize(""), "");
    assert.equal(U.humanize(null), "");
  });
  test("dur: hours/minutes and clock style", () => {
    assert.equal(U.dur(26040), "7h 14m");
    assert.equal(U.dur(2700), "45m");
    assert.equal(U.dur(2749, "clock"), "45:49");
    assert.deepEqual([U.dur(2749, "exact"), U.dur(3725, "exact")], ["45m 49s", "1h 02m 05s"]);
    assert.equal(U.dur(3725, "clock"), "1:02:05");
    assert.equal(U.dur(undefined), "–");
    assert.equal(U.dur(59.6), "1m"); // rounds to 60 s first
  });
  test("metric distance, weight, temperature, elevation, speed", () => {
    assert.equal(U.dist(800), "800\u00a0m");
    assert.equal(U.dist(5230), "5.23\u00a0km");
    assert.equal(U.dist(5230, 1), "5.2\u00a0km");
    assert.equal(U.weight(80.04), "80.0\u00a0kg");
    assert.equal(U.temp(21.4), "21\u00a0°C");
    assert.equal(U.elev(123.4), "123\u00a0m");
    assert.equal(U.speed(3), "10.8\u00a0km/h");
    assert.equal(U.paceUnit(), "/km");
  });
  test("pace: seconds per km as m:ss, bad input = dash", () => {
    assert.equal(U.pace(3.3333333), "5:00");
    assert.equal(U.pace(0), "–");
    assert.equal(U.pace(null), "–");
  });
  test("statute units switch every formatter", () => {
    setData(tinyData({ units: "statute" }));
    assert.equal(U.metric(), false);
    assert.equal(U.dist(1609.344), "1.00\u00a0mi");
    assert.equal(U.dist(10), "33\u00a0ft");
    assert.equal(U.weight(100), "220.5\u00a0lb");
    assert.equal(U.temp(0), "32\u00a0°F");
    assert.equal(U.speed(10), "22.4\u00a0mph");
    assert.equal(U.num(-3.5, 1), "\u22123.5"); // real minus sign, not a hyphen
    assert.equal(U.paceUnit(), "/mi");
    assert.equal(U.pace(1609.344 / 480), "8:00");
  });
});

describe("dates", () => {
  test("addDays crosses month and year ends and leap days", () => {
    assert.equal(U.addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(U.addDays("2028-02-28", 1), "2028-02-29");
    assert.equal(U.addDays("2026-03-01", -1), "2026-02-28");
    assert.equal(U.addDays("2026-12-02", 0), "2026-12-02");
  });
  test("mondayOf gives the Monday of the week (Sunday belongs to the week before)", () => {
    assert.equal(U.mondayOf("2026-12-02"), "2026-11-30"); // Wednesday
    assert.equal(U.mondayOf("2026-11-30"), "2026-11-30"); // Monday
    assert.equal(U.mondayOf("2026-12-06"), "2026-11-30"); // Sunday
    assert.equal(U.mondayOf("2026-12-07"), "2026-12-07");
  });
  test("localToday follows the profile time zone (frozen clock 2026-12-02 09:30 UTC)", () => {
    assert.equal(U.localToday(), TODAY);
    setData(tinyData({ timezone: "Pacific/Auckland" })); // UTC+13 in December
    assert.equal(U.localToday(), "2026-12-02");
    setData(tinyData({ timezone: "Pacific/Pago_Pago" })); // UTC-11
    assert.equal(U.localToday(), "2026-12-01");
  });
  test("fmtDay / relDay / actDate", () => {
    // Older ICU versions (some Node 20 builds) put a comma after the weekday ("Wed, 2 Dec"): compare without commas.
    const nc = (t) => t.replace(/,/g, "");
    assert.equal(nc(U.fmtDay("2026-12-02")), "Wed 2 Dec");
    assert.equal(U.relDay(TODAY), "Today");
    assert.equal(U.relDay("2026-12-01"), "Yesterday");
    assert.equal(nc(U.relDay("2026-11-28")), "Saturday 28 November");
    assert.equal(U.actDate({ startTimeLocal: "2026-12-01 18:30:00" }), "2026-12-01");
  });
  test("clock helpers honour the 12/24 hour profile setting", () => {
    const t = Date.UTC(2026, 11, 2, 14, 5);
    assert.equal(U.clockLocal(t), "14:05");
    assert.equal(U.clockStr("2026-12-02 14:05:00"), "14:05");
    assert.equal(U.clockStr(""), "–");
    assert.equal(U.clockReal(t), "15:05"); // Stockholm = UTC+1 in winter
    setData(tinyData({ timeFormat: "12" }));
    assert.match(U.clockLocal(t), /^2:05\s?pm$/i);
  });
  test("ago", () => {
    const iso = (min) => new Date(Date.now() - min * 60000).toISOString();
    assert.equal(U.ago(iso(0)), "just now");
    assert.equal(U.ago(iso(5)), "5 min ago");
    assert.equal(U.ago(iso(180)), "3 h ago");
    assert.equal(U.ago(iso(60 * 24 * 4)), "4 days ago");
  });
});

describe("statistics", () => {
  test("avg ignores missing values; empty = null", () => {
    assert.equal(U.avg([2, 4, null, undefined, NaN]), 3);
    assert.equal(U.avg([]), null);
    assert.equal(U.avg([null]), null);
    assert.equal(U.avg([0, 0]), 0);
  });
  test("median: odd, even, unsorted, missing values", () => {
    assert.equal(U.median([3, 1, 2]), 2);
    assert.equal(U.median([4, 1, 3, 2]), 2.5);
    assert.equal(U.median([5, null, 1]), 3);
    assert.equal(U.median([]), null);
    assert.equal(U.median([7]), 7);
  });
  test("median does not depend on input order and does not mutate a copy it is given", () => {
    const a = [9, 1, 5, 3, 7];
    assert.equal(U.median(a), 5);
    assert.deepEqual(a, [9, 1, 5, 3, 7]); // filter() makes a copy
  });
  test("rolling: needs 3 values in the window, then averages the last n", () => {
    assert.deepEqual(U.rolling([1, 2, 3, 4], 3), [null, null, 2, 3]);
    assert.deepEqual(U.rolling([1, null, 3, 5], 3), [null, null, null, null]); // the last window [null, 3, 5] holds only 2 values
    assert.deepEqual(U.rolling([1, null, 3, 5, 7], 3), [null, null, null, null, 5]);
    assert.deepEqual(U.rolling([], 3), []);
  });
  test("baseline: average of the n days before the date (the date itself is excluded)", () => {
    setData(tinyData({ days: [{ date: "2026-01-01", rhr: 50 }, { date: "2026-01-02", rhr: 60 }, { date: "2026-01-03", rhr: 100 }, { date: "2026-01-04", rhr: null }] }));
    assert.equal(U.baseline((d) => d.rhr, "2026-01-03"), 55);
    assert.equal(U.baseline((d) => d.rhr, "2026-01-03", 1), 60);
    assert.equal(U.baseline((d) => d.rhr, "2026-01-01"), null);
  });
  test("vsBaseline wording", () => {
    assert.equal(U.vsBaseline(null, 5, "ms"), "");
    assert.equal(U.vsBaseline(50, 50.2, "ms"), "Same as your 30-day average");
    assert.equal(U.vsBaseline(45, 50, "ms"), "5 ms below your 30-day avg (50)");
    assert.equal(U.vsBaseline(55, 50, "bpm"), "5 bpm above your 30-day avg (50)");
  });
  test("judge: relative, absolute and lowerIsBetter, tolerance edges are flat", () => {
    assert.equal(U.judge(110, 100, 0.05), "up");
    assert.equal(U.judge(90, 100, 0.05), "down");
    assert.equal(U.judge(105, 100, 0.05), "flat"); // exactly at the tolerance
    assert.equal(U.judge(95, 100, 0.05), "flat");
    assert.equal(U.judge(52, 50, 1.5, { relative: false }), "up");
    assert.equal(U.judge(52, 50, 1.5, { relative: false, lowerIsBetter: true }), "down");
    assert.equal(U.judge(48, 50, 1.5, { relative: false, lowerIsBetter: true }), "up");
    assert.equal(U.judge(40, 50, 0.05, { lowerIsBetter: true }), "up");
  });
  test("weekly: Monday-to-Sunday totals, oldest first, ends with the current week", () => {
    const acts = [
      { startTimeLocal: "2026-12-02 08:00:00", v: 10 }, // this week (Mon 30 Nov ..)
      { startTimeLocal: "2026-11-30 08:00:00", v: 5 },
      { startTimeLocal: "2026-11-29 23:00:00", v: 7 },  // Sunday of last week
      { startTimeLocal: "2026-11-23 08:00:00", v: 1 },
    ];
    const w = U.weekly(acts, (a) => a.v, 3);
    assert.deepEqual(w, [{ s: "2026-11-16", v: 0 }, { s: "2026-11-23", v: 8 }, { s: "2026-11-30", v: 15 }]);
    assert.equal(U.weekly(acts, (a) => a.missing, 2).every((x) => x.v === 0), true);
  });
});

describe("day helpers and classifiers", () => {
  test("hasDayData / latestDate skip a trailing day that only has a weigh-in", () => {
    const days = [{ date: "2026-12-01", rhr: 50 }, { date: "2026-12-02", weight: 80 }];
    setData(tinyData({ days }));
    assert.equal(U.hasDayData(days[0]), true);
    assert.equal(U.hasDayData(days[1]), false);
    assert.equal(U.latestDate(), "2026-12-01");
    assert.equal(U.hasDayData({ steps: 0 }), true);
    assert.equal(U.hasDayData({ hrv: { avg: 5 } }), true);
  });
  test("latestDate falls back to the last day when nothing has data", () => {
    setData(tinyData({ days: [{ date: "2026-12-01" }, { date: "2026-12-02" }] }));
    assert.equal(U.latestDate(), "2026-12-02");
  });
  test("activity classifiers", () => {
    assert.equal(U.isSwim({ type: "lap_swimming" }), true);
    assert.equal(U.isSwim({ type: "running" }), false);
    assert.equal(U.isStrength({ type: "strength_training" }), true);
    assert.equal(U.isRun({ type: "treadmill_running" }), true);
    assert.equal(U.isRun({ type: "hiking" }), true);
    assert.equal(U.isRide({ type: "indoor_cycling" }), true);
    assert.equal(U.isRealRun({ type: "running", distance: 100 }), true);
    assert.equal(U.isRealRun({ type: "running", distance: 0 }), false);
    assert.equal(U.isRealRun({ type: "walking", distance: 1000 }), false);
  });
  test("actColorVar maps types to the colour tokens", () => {
    const c = U.actColorVar;
    assert.deepEqual(["lap_swimming", "running", "indoor_cycling", "strength_training", "walking", "rock_climbing", "yoga"].map(c),
      ["--act-swim", "--act-run", "--act-bike", "--act-strength", "--act-walk", "--act-climb", null]);
    // Garmin's "bouldering" type is climbing too (it used to get no colour); stair climbing is not.
    assert.deepEqual(["bouldering", "indoor_climbing", "stair_climbing"].map(c), ["--act-climb", "--act-climb", null]);
  });
  test("actTime: swims count elapsed time (rests included), others the duration", () => {
    assert.equal(U.actTime({ type: "lap_swimming", elapsedDuration: 3600, duration: 3000 }), 3600);
    assert.equal(U.actTime({ type: "lap_swimming", duration: 3000 }), 3000);
    assert.equal(U.actTime({ type: "running", elapsedDuration: 9999, duration: 1800 }), 1800);
    assert.equal(U.actTime({ type: "running" }), 0);
  });
});

describe("store (localStorage wrapper)", () => {
  test("round trip and delete", () => {
    U.store.set("k", "v");
    assert.equal(U.store.get("k"), "v");
    U.store.del("k");
    assert.equal(U.store.get("k"), null);
  });
  test("never throws when storage is blocked", () => {
    const saved = globalThis.localStorage;
    globalThis.localStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
    try {
      assert.equal(U.store.get("k"), null);
      assert.doesNotThrow(() => { U.store.set("k", "v"); U.store.del("k"); });
    } finally { globalThis.localStorage = saved; }
  });
});
