#!/usr/bin/env node
/* Checks that the Fitness "At a glance" grid never leaves an empty cell.
   Renders 1 to 9 tiles inside the same markup the app uses (view > card > tiles.glance-tiles > tile.glance-tile) with the real
   site/style.css at 320, 390, 800 and 1280 px, then checks every row: the tiles in it must touch (apart from the gap) and
   together span the full width of the grid. Exit code 1 on any gap. Needs Playwright (see README.md); no data, no network.

   node tools/ui/glance-check.mjs [--site-src DIR] */
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require("playwright"); } catch { /* fall through */ }
  return require(path.join(execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(), "playwright"));
}
const { chromium } = loadPlaywright();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), i = args.indexOf("--site-src");
const SITE = path.resolve(i >= 0 ? args[i + 1] : path.join(HERE, "../../site"));

const tile = (n) => `<div class="tile glance-tile"><div class="label">Tile ${n}</div><div class="value">${n * 11}<small> unit</small></div><div class="sub">A short line of text that may wrap</div></div>`;
const page = (n) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css">
<body><main class="view" data-tab="trends"><section class="card glance"><div class="tiles glance-tiles">${Array.from({ length: n }, (_, k) => tile(k + 1)).join("")}</div></section></main></body>`;

const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/glance") { res.writeHead(200, { "content-type": "text/html" }); return res.end(page(+u.searchParams.get("n"))); }
  const f = path.join(SITE, u.pathname);
  if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": f.endsWith(".css") ? "text/css" : f.endsWith(".woff2") ? "font/woff2" : "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const failures = [];
let checked = 0;
for (const width of [320, 390, 800, 1280]) {
  const p = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage();
  for (let n = 1; n <= 9; n++) {
    await p.goto(`${base}/glance?n=${n}`);
    await p.evaluate(() => document.fonts.ready);
    const r = await p.evaluate(() => {
      const grid = document.querySelector(".glance-tiles"), g = grid.getBoundingClientRect(), cs = getComputedStyle(grid);
      const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), gap = parseFloat(cs.columnGap) || 0;
      const left = g.left + parseFloat(cs.paddingLeft), width = g.width - pad;
      const rects = [...grid.children].map((t) => t.getBoundingClientRect());
      const rowsMap = new Map();
      rects.forEach((t) => { const k = Math.round(t.top); if (!rowsMap.has(k)) rowsMap.set(k, []); rowsMap.get(k).push(t); });
      const bad = [];
      for (const [, row] of rowsMap) {
        row.sort((a, b) => a.left - b.left);
        const sum = row.reduce((x, t) => x + t.width, 0) + gap * (row.length - 1);
        if (Math.abs(row[0].left - left) > 1.5 || Math.abs(sum - width) > 1.5) bad.push(`row of ${row.length}: tiles cover ${sum.toFixed(1)} of ${width.toFixed(1)} px`);
      }
      return { cols: cs.gridTemplateColumns.split(" ").length, bad, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    checked++;
    if (r.bad.length) failures.push(`${width}px, ${n} tiles (${r.cols} columns): ${r.bad.join("; ")}`);
    if (r.overflow) failures.push(`${width}px, ${n} tiles: horizontal scroll`);
  }
}
await browser.close(); server.close();
if (failures.length) { console.error(`Glance grid has gaps:\n${failures.join("\n")}`); process.exit(1); }
console.log(`Glance grid: no empty cells (${checked} renders: 1 to 9 tiles at 320, 390, 800 and 1280 px).`);
