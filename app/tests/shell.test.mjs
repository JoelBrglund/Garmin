// Structure rules for the shell: the CSP in index.html, tab list, and "no inline" rules for the source.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TABS } from "../src/state/store.js";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
const directive = (n) => (csp.split(";").map((s) => s.trim()).find((s) => s.startsWith(`${n} `)) || "");

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
}

test("the CSP is at least as strict as the old site's and has no 'unsafe-inline' or 'unsafe-eval'", () => {
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  assert.equal(directive("script-src"), "script-src 'self'");
  assert.equal(directive("style-src"), "style-src 'self'");
  assert.equal(directive("default-src"), "default-src 'self'");
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'none'/);
  assert.match(directive("connect-src"), /https:\/\/api\.github\.com/);
});

test("the page has no inline script, inline style, or on* handler", () => {
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)/);
  assert.doesNotMatch(html, /<style|\sstyle=|\son[a-z]+=/);
});

test("the five tabs, in order", () => {
  assert.deepEqual(TABS.map((t) => t.id), ["today", "recovery", "training", "schedule", "strength"]);
  for (const t of TABS) assert.ok(fs.existsSync(path.join(ROOT, "src/tabs", t.id, "index.jsx")), t.id);
});

test("source never sets innerHTML or inline handlers (the only HTML injection is the fixed glyph markup in Icon.jsx)", () => {
  for (const f of walk(path.join(ROOT, "src")).filter((p) => /\.(jsx?|mjs)$/.test(p))) {
    const code = fs.readFileSync(f, "utf8");
    assert.doesNotMatch(code, /\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write|\beval\(|new Function/, f);
    if (!f.endsWith("Icon.jsx")) assert.doesNotMatch(code, /dangerouslySetInnerHTML/, `${f}: Garmin text must never go through dangerouslySetInnerHTML`);
  }
});

test("CSS modules: no hard-coded hex colours outside tokens.css", () => {
  for (const f of walk(path.join(ROOT, "src")).filter((p) => p.endsWith(".css") && !p.endsWith("tokens.css"))) {
    const css = fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b(?![\w-])/, `${path.basename(f)} should use a token from tokens.css`);
  }
});
