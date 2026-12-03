import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ICON_NAMES, icon, iconName, activityIcon, activityColorVar, iconTile, SCHEDULE_TYPE } from "../../site/js/icons.js";

const SRC = fs.readFileSync(new URL("../../site/js/icons.js", import.meta.url), "utf8");

test("every glyph is a well-formed solid SVG with the shared attributes", () => {
  assert.ok(ICON_NAMES.length >= 14);
  for (const n of ["strength", "run", "treadmill", "swim", "bike", "indoorbike", "climbing", "walking", "rowing", "yoga", "generic", "heart", "clock", "warning"]) assert.ok(ICON_NAMES.includes(n), n);
  for (const n of ICON_NAMES) {
    const s = icon(n);
    assert.match(s, /^<svg class="icon" viewBox="0 0 24 24"/, n);
    assert.match(s, /fill="currentColor"/, n); // solid pictograms, not outlines
    assert.match(s, /aria-hidden="true"/, n);
    assert.match(s, /focusable="false"/, n);
    assert.ok(s.endsWith("</svg>"), n);
    const opens = (s.match(/<(svg|g)[\s>]/g) || []).length;
    const closes = (s.match(/<\/(svg|g)>/g) || []).length;
    assert.equal(opens, closes, n);
    assert.equal((s.match(/</g) || []).length, (s.match(/>/g) || []).length, n);
    for (const el of s.match(/<(circle|path|rect)\b[^>]*>/g) || []) assert.ok(el.endsWith("/>"), `${n}: ${el}`);
    assert.ok(/<path /.test(s), n);
  }
});

test("activityIcon is a self-contained badge: activity-colour tile plus ink glyph", () => {
  const b = activityIcon("running");
  assert.match(b, /^<svg class="icon icon-badge" viewBox="0 0 24 24"/);
  assert.match(b, /<rect width="24" height="24" rx="6.5" style="fill: var\(--act-run\)"\/>/);
  assert.match(b, /<g class="ic-glyph" transform="translate\(3.12 3.12\) scale\(0.74\)">/);
  assert.ok(b.endsWith("</svg>"));
  assert.equal((b.match(/<svg/g) || []).length, 1);
  assert.match(activityIcon("yoga"), /var\(--act-other\)/); // no activity colour: neutral tile
  for (const [t, v] of Object.entries({ strength_training: "strength", lap_swimming: "swim", cycling: "bike", bouldering: "climb", hiking: "walk" })) assert.match(activityIcon(t), new RegExp(`var\\(--act-${v}\\)`), t);
});

test("typeKeys map to the expected icons", () => {
  const cases = {
    strength_training: "strength", running: "run", trail_running: "run", treadmill_running: "treadmill",
    indoor_running: "treadmill", lap_swimming: "swim", open_water_swimming: "swim", cycling: "bike",
    indoor_cycling: "indoorbike", spinning: "indoorbike", road_biking: "bike", mountain_biking: "bike", bouldering: "climbing",
    indoor_climbing: "climbing", rock_climbing: "climbing", walking: "walking", hiking: "walking",
    rowing: "rowing", indoor_rowing: "rowing", yoga: "yoga", pilates: "yoga",
  };
  for (const [t, n] of Object.entries(cases)) {
    assert.equal(iconName(t), n, t);
    assert.ok(activityIcon(t).includes(icon(n).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")), t); // the badge carries the same glyph
  }
});

test("unknown, empty and stair types fall back to the generic icon", () => {
  for (const t of ["hiit", "cardio", "elliptical", "stair_climbing", "something_new", "", null, undefined]) {
    assert.equal(iconName(t), "generic", String(t));
    assert.equal(iconName(t), "generic");
  }
  assert.equal(icon("nope"), icon("generic"));
});

test("warning, heart and clock are glyphs that take the text colour", () => {
  for (const n of ["warning", "heart", "clock"]) {
    assert.ok(ICON_NAMES.includes(n), n);
    assert.doesNotMatch(icon(n), /style=|var\(--/, n);
  }
});

test("every schedule kind maps to a type with an icon and the same colour as its config token", async () => {
  const { SCH } = await import("../../site/js/config.js");
  for (const [k, v] of Object.entries(SCH.kinds)) {
    assert.ok(SCHEDULE_TYPE[k], k);
    assert.equal(activityColorVar(SCHEDULE_TYPE[k]), v.color, k);
    assert.notEqual(iconName(SCHEDULE_TYPE[k]), "generic", k);
  }
});

test("utility icons exist", () => {
  assert.ok(ICON_NAMES.includes("heart"));
  assert.ok(ICON_NAMES.includes("clock"));
  assert.ok(!ICON_NAMES.includes("flame"));
});

test("iconTile uses the act-icon class and the activity colour token", () => {
  assert.match(iconTile("lap_swimming"), /^<span class="act-icon" style="--c: var\(--act-swim\)" aria-hidden="true"><svg class="icon icon-badge"/);
  assert.match(iconTile("strength_training"), /--act-strength/);
  assert.match(iconTile("running"), /--act-run/);
  assert.match(iconTile("cycling"), /--act-bike/);
  assert.match(iconTile("bouldering"), /--act-climb/);
  assert.match(iconTile("hiking"), /--act-walk/);
  assert.match(iconTile("yoga"), /var\(--act-other\)/);
  assert.equal(activityColorVar("stair_climbing"), null);
  for (const k of Object.values(SCHEDULE_TYPE)) assert.ok(activityColorVar(k), k);
});

test("no hard-coded colours and no emoji in the module", () => {
  const code = SRC.replace(/\/\/.*$/gm, "");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(code));
  assert.ok(!/\b(rgb|rgba|hsl|hsla)\(/.test(code));
  assert.ok(!/(stroke|fill)="(?!none|currentColor)[^"]*"/.test(code));
  assert.ok(!/\bstyle="[^"]*#/.test(code));
  assert.ok(!/[^\u0000-\u007f]/.test(SRC), "non-ASCII characters (emoji) found");
});

test("module has no DOM, window or storage access", () => {
  const code = SRC.replace(/\/\/.*$/gm, "");
  assert.ok(!/\b(document|window|localStorage|sessionStorage|navigator)\b/.test(code));
  assert.deepEqual(code.match(/^import .*$/gm), ['import { actColorVar } from "./util.js";']); // only the pure util helpers
});

test("the schedule's bike session uses the indoor bike icon (winter plan)", () => {
  assert.equal(iconName(SCHEDULE_TYPE.bike), "indoorbike");
});
