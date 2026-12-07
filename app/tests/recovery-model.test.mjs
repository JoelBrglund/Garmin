import test from "node:test";
import assert from "node:assert/strict";
import { setData } from "../src/lib/state.js";
import {
  clockMin, consistencyModel, hrvCopy, hrvSeries, isolated, withAlpha, nightDates, nightModel, pickNight, rangeScale, rhrCopy, rhrSeries, sleepTrend, statusWord, stripNights,
} from "../src/tabs/recovery/model.js";

const day = (date, extra = {}) => ({ date, rhr: 52, hrv: { avg: 55, low: 44, high: 66 }, sleep: { score: 80, total: 27000, deep: 4000, light: 15000, rem: 8000, awake: 1800, needMinutes: 480 }, ...extra });
const rec = (date, over = {}) => ({
  date,
  hrv: { last_night: 56, avg_3night: 55.7, nights_used: 3, baseline_low: 44, baseline_high: 66, baseline_source: "garmin", status: "in range", weekly_avg: 57, garmin_status: "BALANCED" },
  resting_hr: { today: 53, baseline_mean: 51.6, baseline_low: 50.1, baseline_high: 53.1, diff: 1.4, status: "in range" },
  sleep: { score: 78, quality: "FAIR", duration_s: 28013, need_s: 28800, duration_pct_of_need: 97, avg_score_3night: 76 },
  ...over,
});
const data = { days: ["2026-11-30", "2026-12-01", "2026-12-02"].map((d) => day(d)), summary: { recovery_days: [rec("2026-12-01"), rec("2026-12-02")] } };

test("night dates come from the summary, else from raw days", () => {
  assert.deepEqual(nightDates(data), ["2026-12-01", "2026-12-02"]);
  assert.deepEqual(nightDates({ days: data.days }), ["2026-11-30", "2026-12-01", "2026-12-02"]);
  assert.deepEqual(nightDates(null), []);
  assert.equal(pickNight(["a", "b"], "zzz"), "b");
  assert.equal(pickNight([], null), null);
});

test("rangeScale puts the range in the middle half", () => {
  const r = rangeScale(55, 44, 66);
  assert.ok(Math.abs(r.lo - 0.25) < 1e-9 && Math.abs(r.hi - 0.75) < 1e-9 && Math.abs(r.pos - 0.5) < 1e-9);
  assert.equal(rangeScale(500, 44, 66).pos, 1);
  assert.equal(rangeScale(null, 44, 66), null);
  assert.equal(rangeScale(5, 10, 10), null);
});

test("nightModel merges summary and raw day", () => {
  const m = nightModel(data, "2026-12-02");
  assert.equal(m.sleep.total, 28013);
  assert.equal(m.sleep.stages.length, 4);
  assert.equal(m.sleep.stages.reduce((t, x) => t + x.share, 0) >= 99, true);
  assert.equal(m.hrv.focus, 55.7);
  assert.equal(m.hrv.focusIsAvg, true);
  assert.equal(m.empty, false);
});

test("nightModel never throws on missing pieces", () => {
  assert.equal(nightModel(null, null), null);
  const bare = nightModel({ days: [{ date: "2026-12-02" }], summary: null }, "2026-12-02");
  assert.equal(bare.empty, true);
  assert.equal(bare.hrv.scale, null);
  const noBand = nightModel({ days: [day("2026-12-02")], summary: { recovery_days: [rec("2026-12-02", { hrv: { last_night: 50, avg_3night: null, nights_used: 1, baseline_low: null, baseline_high: null, status: null } })] } }, "2026-12-02");
  assert.equal(noBand.hrv.low, null);
  assert.equal(noBand.hrv.focus, 50);
  assert.equal(noBand.hrv.focusIsAvg, false);
});

test("copy: plain sentences for each case", () => {
  const m = nightModel(data, "2026-12-02");
  assert.match(hrvCopy(m.hrv).headline, /within your usual range of 44 to 66 ms/);
  assert.match(hrvCopy({ ...m.hrv, status: "below range" }).headline, /below your usual range/);
  assert.match(hrvCopy({ ...m.hrv, low: null, high: null }).detail, /Needs 4 weeks of data for a range/);
  assert.match(hrvCopy({ ...m.hrv, focus: null }).headline, /No HRV reading/);
  assert.match(rhrCopy({ ...m.rhr, status: "above range" }).headline, /Higher than your usual range of 50 to 53 bpm/);
  assert.match(rhrCopy({ ...m.rhr, low: null }).detail, /Needs 4 weeks/);
  assert.deepEqual(statusWord("rhr", "above range"), ["Higher than usual", "warning"]);
  assert.deepEqual(statusWord("hrv", "below range"), ["Below range", "warning"]);
  assert.equal(statusWord("hrv", null), null);
});

test("copy has no banned punctuation", () => {
  const m = nightModel(data, "2026-12-02");
  const all = [hrvCopy(m.hrv), rhrCopy(m.rhr), hrvCopy({ ...m.hrv, status: "above range" })].flatMap((c) => [c.headline, c.detail]).join(" ");
  assert.doesNotMatch(all, /[!→·—]/);
});

test("series: windows end at the selected night; band falls back to the flat range", () => {
  const h = hrvSeries(data, "2026-12-01", 30, { low: 40, high: 70 });
  assert.deepEqual(h.dates, ["2026-11-30", "2026-12-01"]);
  assert.deepEqual(h.lows, [44, 44]);
  const noBand = hrvSeries({ days: [day("2026-12-01", { hrv: { avg: 50 } })] }, "2026-12-01", 30, null);
  assert.equal(noBand.lows, null);
  const r = rhrSeries(data, "2026-12-02", 2, { low: 50, high: 53 });
  assert.deepEqual(r.lows, [50, 50]);
  assert.equal(rhrSeries(data, "2026-12-02", 2, null).lows, null);
});

test("sleep trend: stacks need all four stages; averages skip missing nights", () => {
  const d = { days: [day("2026-12-01"), day("2026-12-02", { sleep: { score: 60, total: 20000, deep: 3000 } }), day("2026-12-03", { sleep: null })] };
  const t = sleepTrend(d, "2026-12-03", 14);
  assert.equal(t.stages[0].values[0], 4000 / 3600);
  assert.equal(t.stages[0].values[1], null);
  assert.equal(t.score[2], null);
  assert.equal(t.nights, 2);
  assert.equal(t.avgScore, 70);
});

test("chart helpers", () => {
  assert.deepEqual(isolated([null, 1, null, 2, 3, null, 4]), [1, 6]);
  assert.equal(withAlpha("#338ced", 0.5), "rgba(51,140,237,0.5)");
  assert.equal(withAlpha("red", 0.5), "red");
});

test("sleep consistency: headline, medians past midnight, window filter, too few nights", () => {
  setData({ days: [], timezone: "UTC", timeFormat: "24" });
  const win = (o = {}) => ({ nights: 10, bed_spread: 42, wake_spread: 18, bed_median: 1410, wake_median: 425, level: "mixed", reason: null, ...o });
  const nights = [["2026-11-10", 1380, 420], ["2026-12-01", 1470, 430], ["2026-12-02", 1400, 425]].map(([date, bed, wake]) => ({ date, bed, wake }));
  const d = { summary: { sleep_consistency: { as_of: "2026-12-02", nights, last_14: win(), last_30: win({ nights: 3, bed_spread: null, level: null, reason: "Needs 7 nights with sleep times." }) } } };
  const c = consistencyModel(d, 14);
  assert.equal(c.ok, true);
  assert.equal(c.headline, "Bedtime varies by 42 min");
  assert.deepEqual(c.word, ["Mixed", "warning"]);
  assert.equal(c.bedMedian, "23:30");
  assert.equal(c.wakeMedian, "07:05");
  assert.deepEqual(c.dates, ["2026-12-01", "2026-12-02"]); // 10 Nov is outside 14 days
  assert.ok(Math.abs(c.bed[0] - 24.5) < 1e-9);
  assert.equal(clockMin(1470), "00:30");
  const few = consistencyModel(d, 30);
  assert.equal(few.ok, false);
  assert.equal(few.reason, "Needs 7 nights with sleep times.");
  assert.equal(consistencyModel({ summary: null }, 14), null);
});

test("night strip: newest nights, status tone and the button name", () => {
  const sl = (score, status) => ({ score, status });
  const d = { summary: { recovery_days: [rec("2026-11-30", { sleep: sl(55, "below range") }), rec("2026-12-01", { sleep: sl(78, "in range") }), rec("2026-12-02", { sleep: sl(92, "above range") }), rec("2026-12-03", { sleep: {} })] } };
  const all = nightDates(d);
  const strip = stripNights(d, all, 3);
  assert.deepEqual(strip.map((x) => x.date), ["2026-12-01", "2026-12-02", "2026-12-03"]);
  assert.deepEqual(strip.map((x) => x.tone), ["good", "above", "none"]);
  assert.equal(strip[0].label, "Tue 1 Dec, sleep score 78, in range");
  assert.equal(strip[2].label, "Thu 3 Dec, no sleep score");
  assert.equal(stripNights(d, all)[0].tone, "warning");
  assert.deepEqual(stripNights(null, []), []);
});
