// sparkGeometry / sparkHtml (site/js/spark.js): pure geometry for the "At a glance" sparklines.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import "./helpers.mjs";
import { sparkGeometry, sparkHtml } from "../../site/js/spark.js";

describe("sparkGeometry", () => {
  test("empty, all-null and non-numbers give null", () => {
    assert.equal(sparkGeometry([]), null);
    assert.equal(sparkGeometry([null, undefined, NaN]), null);
    assert.equal(sparkHtml([], { color: "#000", name: "x" }), "");
  });
  test("one point: centred dot, no line", () => {
    const g = sparkGeometry([42]);
    assert.deepEqual(g.last, { x: 50, y: 50 });
    assert.equal(g.line, "");
    assert.equal(g.area, "");
    assert.equal(g.latest, 42);
    assert.equal(g.count, 1);
  });
  test("flat series sits in the middle", () => {
    const g = sparkGeometry([5, 5, 5]);
    assert.equal(g.line, "M0,50L50,50L100,50");
    assert.deepEqual(g.last, { x: 100, y: 50 });
    assert.equal(g.min, 5); assert.equal(g.max, 5);
  });
  test("rising series: low at the bottom, high at the top, within the padding", () => {
    const g = sparkGeometry([0, 5, 10]);
    assert.equal(g.line, "M0,88L50,50L100,12");
    assert.equal(g.area, "M0,100L0,88L50,50L100,12L100,100Z");
    assert.deepEqual(g.last, { x: 100, y: 12 });
    assert.equal(g.latest, 10);
  });
  test("nulls leave a gap and the end dot is the last real value", () => {
    const g = sparkGeometry([1, 2, null, 3, 4, null]);
    assert.equal(g.line.split("M").length - 1, 2); // two separate runs
    assert.equal(g.latest, 4);
    assert.equal(g.count, 4);
    assert.equal(g.last.x, 80);
  });
  test("an isolated point between gaps has no line but still counts", () => {
    const g = sparkGeometry([null, 3, null]);
    assert.equal(g.line, "");
    assert.deepEqual(g.last, { x: 50, y: 50 });
  });
});

describe("sparkHtml", () => {
  test("aria-label has latest value and range; the name is escaped", () => {
    const s = String(sparkHtml([50, 60, 55], { color: "#123456", name: "Resting <b>", fmt: (v) => `${v} bpm` }));
    assert.match(s, /aria-label="Resting &lt;b&gt;: latest 55 bpm, range 50 bpm to 60 bpm"/);
    assert.match(s, /role="img"/);
    assert.match(s, /class="spark-dot" style="left:100%;top:/);
  });
});
