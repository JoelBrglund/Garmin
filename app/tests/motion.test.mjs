import assert from "node:assert/strict";
import { test } from "node:test";
import { countText, isPull, sheetFrom, swipeDir } from "../src/lib/motion.js";

test("countText counts up to the final text with the same decimals", () => {
  assert.equal(countText("62", 0), "0");
  assert.equal(countText("62", 1), "62");
  assert.equal(countText("5.4", 1), "5.4");
  assert.equal(countText("5.4", 0), "0.0");
  assert.ok(Number(countText("100", 0.5)) > 50); // eased: fast at the start
});
test("countText leaves non-numbers alone", () => {
  for (const t of ["–", "7:30", "1,234", "", "1.2.3"]) assert.equal(countText(t, 0.3), t);
});
test("swipeDir needs a long, mostly horizontal, quick swipe", () => {
  assert.equal(swipeDir({ dx: -90, dy: 10, ms: 200 }), -1);
  assert.equal(swipeDir({ dx: 90, dy: -20, ms: 200 }), 1);
  assert.equal(swipeDir({ dx: 40, dy: 0, ms: 100 }), 0); // too short
  assert.equal(swipeDir({ dx: 90, dy: 80, ms: 200 }), 0); // a diagonal or vertical scroll
  assert.equal(swipeDir({ dx: 90, dy: 0, ms: 1500 }), 0); // a slow drag
});
test("isPull needs a long, mostly vertical pull down", () => {
  assert.equal(isPull({ dx: 5, dy: 100 }), true);
  assert.equal(isPull({ dx: 5, dy: 40 }), false);
  assert.equal(isPull({ dx: 90, dy: 100 }), false);
  assert.equal(isPull({ dx: 0, dy: -100 }), false);
});
test("sheetFrom starts on the tapped row, or is null without one", () => {
  const card = { left: 0, top: 400, width: 390, height: 440 };
  const f = sheetFrom({ left: 0, top: 200, width: 390, height: 60, bottom: 260 }, card, 844);
  assert.equal(f.x, 0);
  assert.equal(f.y, 230 - 620);
  assert.equal(f.sx, 1);
  assert.equal(f.sy, 0.2); // never squashed flatter than a fifth
  assert.equal(sheetFrom(null, card, 844), null);
  assert.equal(sheetFrom({ left: 0, top: 900, width: 10, height: 10, bottom: 910 }, card, 844), null); // below the screen
  assert.equal(sheetFrom({ left: 0, top: 0, width: 0, height: 0, bottom: 0 }, card, 844), null);
});
