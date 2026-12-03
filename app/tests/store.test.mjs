// The app store: setData picks the selected day and night and keeps the pure modules' copy in step.
import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./helpers.mjs";
import { DATA } from "../src/lib/state.js";
import { day, data, night, setData, setStatus, status, tab } from "../src/state/store.js";

test("setData selects today (the fixture has it) and the latest night, and updates lib/state", () => {
  const d = fixture();
  setData(d, "pw");
  assert.equal(data.value, d);
  assert.equal(DATA, d);
  assert.equal(day.value, "2026-12-02");
  assert.ok(d.days.find((x) => x.date === night.value).sleep);
});

test("a day that is no longer in the data is replaced; a valid selection is kept", () => {
  const d = fixture();
  setData(d, "pw");
  day.value = "2026-11-20";
  setData(fixture());
  assert.equal(day.value, "2026-11-20");
  day.value = "1999-01-01";
  setData(fixture());
  assert.equal(day.value, "2026-12-02");
});

test("the Strength tab falls back to Today when the data has no Hevy block", () => {
  const d = fixture(); delete d.hevy;
  tab.value = "strength";
  setData(d);
  assert.equal(tab.value, "today");
});

test("setData(null) clears everything", () => {
  setData(fixture(), "pw");
  setData(null);
  assert.equal(data.value, null);
  assert.equal(day.value, null);
});

test("setStatus clears itself after the given time", async () => {
  setStatus("hello", "error", 10);
  assert.deepEqual(status.value, { text: "hello", kind: "error" });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(status.value.text, "");
});
