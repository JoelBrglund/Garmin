// The service-worker generator: precache list and content-hash cache name (build/sw-plugin.js).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { precacheFor, renderSw } from "../build/sw-plugin.js";

function dist(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sw-"));
  for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), body); }
  return dir;
}
const BASE = { "index.html": "<html>", "assets/a-1.js": "a", "assets/s-1.css": "s", "icons/i.png": "p", "fonts/OFL.txt": "licence" };

test("lists every file except sw.js, data.enc, source maps and the licence text", () => {
  const d = dist({ ...BASE, "sw.js": "old", "data.enc": "{}", "assets/a-1.js.map": "m" });
  assert.deepEqual(precacheFor(d).files, ["assets/a-1.js", "assets/s-1.css", "icons/i.png", "index.html"]);
});

test("the cache name is a content hash: stable for data-only runs, new for any code change", () => {
  const a = precacheFor(dist(BASE)).hash;
  assert.equal(precacheFor(dist({ ...BASE, "data.enc": "different data" })).hash, a);
  assert.equal(precacheFor(dist(BASE)).hash, a);
  assert.notEqual(precacheFor(dist({ ...BASE, "assets/a-1.js": "changed" })).hash, a);
  assert.notEqual(precacheFor(dist({ ...BASE, "assets/new.js": "x" })).hash, a);
});

test("renderSw fills both placeholders and the result is valid JavaScript", () => {
  const tpl = fs.readFileSync(new URL("../build/sw.template.js", import.meta.url), "utf8");
  const out = renderSw(tpl, ["index.html", "assets/a-1.js"], "abc123");
  assert.match(out, /const CACHE = "garmin-abc123";/);
  assert.match(out, /const PRECACHE = \["\.\/","index\.html","assets\/a-1\.js"\];/);
  assert.doesNotMatch(out, /__CACHE__|__PRECACHE__/);
  assert.doesNotThrow(() => new Function(out));
});
