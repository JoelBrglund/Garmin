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

test("service worker precaches the self-hosted fonts, and the stylesheet only references fonts that exist", () => {
  const sw = readFileSync(join(SITE, "sw.js"), "utf8");
  const shell = [...sw.slice(sw.indexOf("const SHELL")).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const fonts = readdirSync(join(SITE, "fonts")).filter((f) => f.endsWith(".woff2")).map((f) => `fonts/${f}`);
  assert.ok(fonts.length >= 1);
  assert.deepEqual(fonts.filter((f) => !shell.includes(f)), []);
  const css = readFileSync(join(SITE, "style.css"), "utf8");
  for (const m of css.matchAll(/url\("(fonts\/[^"]+)"\)/g)) assert.ok(fonts.includes(m[1]), `${m[1]} is in the CSS but missing`);
  assert.ok(readdirSync(join(SITE, "fonts")).includes("OFL.txt"), "keep the font licence next to the font files");
});

test("the app is dark only: no light theme tokens, media branches or theme toggles", () => {
  const css = readFileSync(join(SITE, "style.css"), "utf8");
  const html = readFileSync(join(SITE, "index.html"), "utf8");
  assert.doesNotMatch(css, /prefers-color-scheme|data-theme/);
  assert.match(css, /color-scheme: dark/);
  assert.doesNotMatch(html, /prefers-color-scheme|data-theme|content="light/);
  assert.match(html, /<meta name="theme-color" content="#000000">/);
  assert.match(readFileSync(join(SITE, "manifest.webmanifest"), "utf8"), /"theme_color": "#000000"/);
});
