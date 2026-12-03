// Every JavaScript module the page loads must be in the service worker's SHELL list, otherwise the installed app
// fails to open offline (silently, because online it just fetches the file). This test fails when a new file is forgotten.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SITE = new URL("../../site/", import.meta.url).pathname;

function jsFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "icons" ? [] : jsFiles(p);
    return p.endsWith(".js") ? [relative(SITE, p)] : [];
  });
}

test("service worker precaches every site JavaScript file except the optional demo", () => {
  const sw = readFileSync(join(SITE, "sw.js"), "utf8");
  const shell = [...sw.slice(sw.indexOf("const SHELL")).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const missing = jsFiles(SITE).filter((f) => f !== "sw.js" && f !== "demo-hevy.js" && !shell.includes(f));
  assert.deepEqual(missing, []);
});

test("every SHELL entry exists", () => {
  const sw = readFileSync(join(SITE, "sw.js"), "utf8");
  const block = sw.slice(sw.indexOf("const SHELL"), sw.indexOf("];", sw.indexOf("const SHELL")));
  const entries = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((e) => e !== "./");
  for (const e of entries) assert.doesNotThrow(() => statSync(join(SITE, e)), `${e} is listed but missing`);
});
