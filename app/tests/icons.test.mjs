// Tests for src/lib/icons.js (the glyph data) and the helpers around it. Ported from tests/js/icons.test.mjs;
// the string builders (icon(), activityIcon()) became components, so the markup checks apply to the glyph strings.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { GLYPHS, GLYPH_OFFSET, GLYPH_SCALE, ICON_NAMES, activityColorVar, iconName, SCHEDULE_TYPE } from "../src/lib/icons.js";

const SRC = fs.readFileSync(new URL("../src/lib/icons.js", import.meta.url), "utf8");

test("every glyph is well-formed solid SVG content", () => {
  for (const n of ["strength", "run", "treadmill", "swim", "bike", "indoorbike", "climbing", "walking", "rowing", "yoga", "generic", "heart", "clock", "warning"]) assert.ok(ICON_NAMES.includes(n), n);
  for (const n of ICON_NAMES) {
    const s = GLYPHS[n];
    const opens = (s.match(/<g[\s>]/g) || []).length, closes = (s.match(/<\/g>/g) || []).length;
    assert.equal(opens, closes, n);
    assert.equal((s.match(/</g) || []).length, (s.match(/>/g) || []).length, n);
    for (const el of s.match(/<(circle|path|rect)\b[^>]*>/g) || []) assert.ok(el.endsWith("/>"), `${n}: ${el}`);
    assert.ok(/<path /.test(s), n);
    assert.doesNotMatch(s, /style=/, `${n}: inline styles are blocked by the CSP`);
  }
});

test("badge geometry is unchanged", () => {
  assert.equal(GLYPH_SCALE, 0.74);
  assert.equal(GLYPH_OFFSET, 3.12);
});

test("typeKeys map to the expected icons", () => {
  const cases = {
    strength_training: "strength", running: "run", trail_running: "run", treadmill_running: "treadmill",
    indoor_running: "treadmill", lap_swimming: "swim", open_water_swimming: "swim", cycling: "bike",
    indoor_cycling: "indoorbike", spinning: "indoorbike", road_biking: "bike", mountain_biking: "bike", bouldering: "climbing",
    indoor_climbing: "climbing", rock_climbing: "climbing", walking: "walking", hiking: "walking",
    rowing: "rowing", indoor_rowing: "rowing", yoga: "yoga", pilates: "yoga",
  };
  for (const [t, n] of Object.entries(cases)) assert.equal(iconName(t), n, t);
});

test("unknown, empty and stair types fall back to the generic icon", () => {
  for (const t of ["hiit", "cardio", "elliptical", "stair_climbing", "something_new", "", null, undefined]) assert.equal(iconName(t), "generic", String(t));
});

test("activity colour tokens", () => {
  for (const [t, v] of Object.entries({ strength_training: "strength", lap_swimming: "swim", cycling: "bike", bouldering: "climb", hiking: "walk", running: "run" })) assert.equal(activityColorVar(t), `--act-${v}`, t);
  assert.equal(activityColorVar("yoga"), null); // neutral tile
  assert.equal(activityColorVar("stair_climbing"), null);
  for (const k of Object.values(SCHEDULE_TYPE)) assert.ok(activityColorVar(k), k);
});

test("every schedule kind maps to a type with an icon and the same colour as its config token", async () => {
  const { SCH } = await import("../src/lib/config.js");
  for (const [k, v] of Object.entries(SCH.kinds)) {
    assert.ok(SCHEDULE_TYPE[k], k);
    assert.equal(activityColorVar(SCHEDULE_TYPE[k]), v.color, k);
    assert.notEqual(iconName(SCHEDULE_TYPE[k]), "generic", k);
  }
  assert.equal(iconName(SCHEDULE_TYPE.bike), "indoorbike"); // winter plan: the bike session is indoors
});

test("no hard-coded colours and no emoji in the module", () => {
  const code = SRC.replace(/\/\/.*$/gm, "");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(code));
  assert.ok(!/\b(rgb|rgba|hsl|hsla)\(/.test(code));
  assert.ok(!/(stroke|fill)="(?!none|currentColor)[^"]*"/.test(code));
  assert.ok(!/[^\x20-\x7e\n\t]/.test(SRC), "non-ASCII characters (emoji) found");
});

test("module has no DOM, window or storage access", () => {
  const code = SRC.replace(/\/\/.*$/gm, "");
  assert.ok(!/\b(document|window|localStorage|sessionStorage|navigator)\b/.test(code));
  assert.deepEqual(code.match(/^import .*$/gm), ['import { actColorVar } from "./util.js";']);
});
