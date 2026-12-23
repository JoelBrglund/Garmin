import test from "node:test";
import assert from "node:assert/strict";
import { useData } from "./helpers.mjs";
import { setData } from "../src/lib/state.js";
import {
  clockMin, consistencyModel, hrvNote, hrvSeries, isolated, withAlpha, nightDates, nightModel, nightSpan, pickNight, recoveryHead, rhrNote, rhrSeries, sleepTrend, statusWord, stripNights,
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
  const noBand = nightModel({ days: [day("2026-12-02")], summary: { recovery_days: [rec("2026-12-02", { hrv: { last_night: 50, avg_3night: null, nights_used: 1, baseline_low: null, baseline_high: null, status: null } })] } }, "2026-12-02");
  assert.equal(noBand.hrv.low, null);
  assert.equal(noBand.hrv.focus, 50);
  assert.equal(noBand.hrv.focusIsAvg, false);
});

test("notes: status, a second fact and the usual range on one line", () => {
  const m = nightModel(data, "2026-12-02");
  assert.equal(hrvNote(m.hrv), "In range, last night 56, usual 44 to 66");
  assert.match(hrvNote({ ...m.hrv, status: "below range" }), /^Below range, /);
  assert.match(hrvNote({ ...m.hrv, low: null, high: null }), /needs 4 weeks of data for a range$/);
  assert.equal(hrvNote({ ...m.hrv, focus: null }), "No reading for this night");
  assert.equal(rhrNote({ ...m.rhr, status: "above range" }), "Higher than usual, average 51.6, usual 50 to 53");
  assert.match(rhrNote({ ...m.rhr, low: null }), /needs 4 weeks/);
  assert.deepEqual(statusWord("rhr", "above range"), ["Higher than usual", "warning"]);
  assert.deepEqual(statusWord("hrv", "below range"), ["Below range", "warning"]);
  assert.equal(statusWord("hrv", null), null);
});

test("night bars: hours never wrap at midnight, and the span covers every night", () => {
  const at = (s) => Date.parse(s);
  const d = { ...data, days: [day("2026-12-01", { sleep: { start: at("2026-11-30T23:30:00Z"), end: at("2026-12-01T07:00:00Z") } }), day("2026-12-02", { sleep: { start: at("2026-12-02T01:15:00Z"), end: at("2026-12-02T08:30:00Z") } })] };
  useData(d);
  const n = stripNights(d, ["2026-12-01", "2026-12-02"]);
  assert.deepEqual(n.map((x) => [x.bed, x.wake]), [[23.5, 31], [25.25, 32.5]]);
  assert.deepEqual(nightSpan(n), { from: 23, to: 33 });
  assert.equal(nightSpan(stripNights(data, ["2026-12-01"])), null);
  assert.deepEqual(recoveryHead(d, "2026-12-02").sub, "01:15 to 08:30");
  assert.deepEqual(recoveryHead(null, null), { title: "Recovery", sub: "" });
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
