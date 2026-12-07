#!/usr/bin/env node
// Browser checks for the Training tab only (the built app in dist/, Chrome via Playwright).
//   npm run build && PYTHON=... node scripts/e2e-training.mjs [--shots DIR]
// For each fixture variant (full, no-swims, no-weight, no-running, short-history, no-activities, bare, no-summary) and width
// (390, 320, 1280): opens the tab, then checks no console errors, no sideways scroll (also at 200 % text), controls >= 44 px,
// axe, and keeps a full-page screenshot. Also: the large glance tiles fill their row, the rest are plain rows, the sheet traps focus, filters work.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PASSPHRASE, REPO, encryptJson } from "./fixture.mjs";

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require("playwright"); } catch { /* fall through */ }
  return require(path.join(execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(), "playwright"));
}
const { chromium } = loadPlaywright();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, "../dist");
const args = process.argv.slice(2);
const SHOTS = path.resolve(args.includes("--shots") ? args[args.indexOf("--shots") + 1] : path.join(os.tmpdir(), "garmin-training-shots"));
fs.mkdirSync(SHOTS, { recursive: true });
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const NOW = "2026-12-02T09:30:00Z";
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"} ${msg}`); if (!cond) failures++; };

/* fixture variants with the derived summary (what fetch_garmin.py would write) */
const PY = process.env.PYTHON || "python3";
function variantData(variant) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tr-fixture-"));
  const file = path.join(dir, "data.json");
  const a = [path.join(REPO, "tools/ui/make_fixture.py"), "--json", file];
  if (variant !== "full" && variant !== "no-summary") a.push("--variant", variant);
  execFileSync(PY, a, { stdio: ["ignore", "ignore", "ignore"] });
  execFileSync(PY, ["-c", `import sys,json; sys.path.insert(0, ${JSON.stringify(path.join(REPO, "fetch"))}); from summarize import summarise; d=json.load(open(${JSON.stringify(file)})); d['summary']=summarise(d); json.dump(d, open(${JSON.stringify(file)},'w'))`]);
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  if (variant === "no-summary") d.summary = null;
  fs.rmSync(dir, { recursive: true, force: true });
  return { ...d, generatedAt: "2026-12-02T09:20:00Z" };
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webmanifest": "application/manifest+json", ".png": "image/png", ".woff2": "font/woff2", ".txt": "text/plain" };
let dataEnc = "{}";
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (!p.startsWith("/Garmin/")) { res.writeHead(404); return res.end(); }
  const rel = p.slice("/Garmin/".length) || "index.html";
  if (rel === "data.enc") { res.writeHead(200, { "content-type": "application/json", "cache-control": "no-cache" }); return res.end(dataEnc); }
  const file = path.join(DIST, rel);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end("not found"); }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/Garmin/`;
const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());

async function axe(page, label) {
  await page.evaluate(AXE);
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] }));
  ok(r.violations.length === 0, `axe: ${label}${r.violations.length ? ` -> ${r.violations.map((v) => `${v.id}(${v.nodes.length}): ${v.nodes[0].target} ${v.nodes[0].failureSummary?.split("\n")[1] || ""}`).join("; ")}` : ""}`);
}
const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

async function open(variant, width, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: "reduce", locale: "en-GB", timezoneId: "Europe/Stockholm", serviceWorkers: "block", ...extra });
  const page = await ctx.newPage();
  const problems = [];
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/Service Worker registration blocked/.test(m.text())) problems.push(`console.${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`); });
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => { try { if (localStorage.getItem("monthly-seen") === null) localStorage.setItem("monthly-seen", "2026-11"); } catch { /* none */ } }); // the monthly sheet is checked in e2e-monthly.mjs
  await page.goto(BASE);
  await page.fill("#pass", PASSPHRASE);
  await page.uncheck("#remember");
  await page.click("#unlock-btn");
  await page.waitForSelector("#app #view > *", { timeout: 15000 });
  await page.click('nav button[data-tab="training"]');
  await page.waitForFunction(() => document.querySelector("#view-title")?.textContent === "Training");
  await page.waitForTimeout(400);
  return { ctx, page, problems };
}


async function covered(page) { // every row of the glance grid starts at the left edge and ends at the right edge
  return page.evaluate(() => {
    const grid = document.querySelector('[data-testid="glance-grid"]');
    if (!grid) return [];
    const g = grid.getBoundingClientRect();
    const rows = new Map();
    [...grid.children].forEach((t) => { const b = t.getBoundingClientRect(); const k = Math.round(b.top); (rows.get(k) || rows.set(k, []).get(k)).push(b); });
    const bad = [];
    rows.forEach((r) => { const l = Math.min(...r.map((b) => b.left)), rt = Math.max(...r.map((b) => b.right)); if (Math.abs(l - g.left) > 1 || Math.abs(rt - g.right) > 1) bad.push(`row of ${r.length}: ${Math.round(l - g.left)}..${Math.round(rt - g.right)}`); });
    return bad;
  });
}

for (const variant of ["full", "no-swims", "no-weight", "no-running", "short-history", "no-activities", "bare", "no-summary"]) {
  dataEnc = JSON.stringify(await encryptJson(variantData(variant)));
  for (const width of [390, 320, 1280]) {
    const tag = `${variant} ${width}px`;
    const { ctx, page, problems } = await open(variant, width);
    ok(await noSideways(page), `${tag}: no sideways scroll`);
    const small = await page.evaluate(() => [...document.querySelectorAll("#view button, #view summary")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.height < 43.5 || b.width < 43.5); }).map((e) => `${e.tagName}:${e.textContent.trim().slice(0, 20)}`));
    ok(small.length === 0, `${tag}: controls >= 44 px${small.length ? ` (${small.join(", ")})` : ""}`);
    const tiny = await page.evaluate(() => [...document.querySelectorAll("#view *")].filter((e) => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.textContent.trim().slice(0, 20)));
    ok(tiny.length === 0, `${tag}: no text under 12 px${tiny.length ? ` (${tiny.join(", ")})` : ""}`);
    const text = await page.textContent("#view");
    ok(!/NaN|undefined|null|Infinity/.test(text), `${tag}: no NaN or undefined in the text`);
    const tiles = await page.locator('[data-testid="glance-tile"]').count();
    const expect = { full: 7, "no-swims": 5, "no-weight": 6, "no-running": null, "short-history": null, "no-activities": null, bare: 0, "no-summary": null }[variant];
    if (expect !== null) ok(tiles === expect, `${tag}: ${expect} glance tiles (${tiles})`);
    if (await page.locator('[data-testid="glance-grid"]').count()) ok((await covered(page)).length === 0, `${tag}: large glance tiles fill their row (${tiles} tiles)`);
    if (variant === "full") {
      ok((await page.locator('#view [data-testid="activity-row"]').count()) >= 3, `${tag}: log rows drawn (this week open)`);
      ok((await page.locator("#view canvas").count()) === 0, `${tag}: charts are in closed folds (hours, weekly load)`);
      await page.locator("#tr-hours > summary").click(); await page.waitForTimeout(500);
      ok((await page.locator("#tr-hours canvas").count()) === 1, `${tag}: hours chart draws when its fold opens`);
      await page.locator("#tr-hours > summary").click();
    }
    if (variant === "no-activities") ok(/No activities yet/.test(text), `${tag}: calm empty log`);
    if (variant === "full") { const h = await page.evaluate(() => document.documentElement.scrollHeight); console.log(`INFO ${tag}: default page height ${h}px`); if (width === 390) ok(h < 3500, `${tag}: default page under 3500 px (${h})`); }
    await axe(page, tag);
    if (width !== 320 || variant === "full") {
      await page.evaluate(() => document.querySelectorAll("#view details").forEach((d) => { d.open = true; }));
      await page.waitForTimeout(500);
      ok(await noSideways(page), `${tag}: no sideways scroll with everything open`);
      await axe(page, `${tag} (everything open)`);
      await page.screenshot({ path: path.join(SHOTS, `training-${variant}-${width}.png`), fullPage: true });
    }
    if (variant === "full" && width === 390) {
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      await page.waitForTimeout(400);
      ok(await noSideways(page), `${tag}: no sideways scroll at 200% text`);
      const rowOver = await page.evaluate(() => [...document.querySelectorAll('[data-testid="activity-row"]')].filter((r) => r.scrollWidth > r.clientWidth + 1).length);
      ok(rowOver === 0, `${tag}: log rows do not overflow at 200% text`);
      ok((await covered(page)).length === 0, `${tag}: glance grid has no hole at 200% text`);
      await page.screenshot({ path: path.join(SHOTS, `training-${variant}-${width}-200pct.png`), fullPage: true });
      await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
    }
    ok(problems.length === 0, `${tag}: no console errors or failed requests${problems.length ? ` -> ${problems.slice(0, 3).join(" | ")}` : ""}`);
    await ctx.close();
  }
}

/* behaviour on the full fixture */
dataEnc = JSON.stringify(await encryptJson(variantData("full")));
for (const width of [320, 390, 800, 1280]) { // the large tiles: side by side from 340 px, a lone one spans the row; rows have no card
  const { ctx, page } = await open("full", width);
  const lay = await page.evaluate(() => {
    const g = document.querySelector('[data-testid="glance-grid"]');
    const [a, b] = [...g.children].map((e) => e.getBoundingClientRect());
    const row = document.querySelector('[data-testid="glance-list"] button');
    const cs = getComputedStyle(row);
    return { sideBySide: Math.abs(a.top - b.top) < 1, rowBorder: cs.borderLeftWidth, rowFill: cs.backgroundColor };
  });
  ok(lay.sideBySide === (width >= 340), `glance: large tiles ${width >= 340 ? "side by side" : "stacked"} at ${width}px`);
  ok(lay.rowBorder === "0px" && lay.rowFill === "rgba(0, 0, 0, 0)", `glance: rows have no card border or fill at ${width}px`);
  await page.evaluate(() => document.querySelector('[data-testid="glance-grid"]').lastElementChild.remove());
  ok((await covered(page)).length === 0, `glance: a lone large tile spans the row at ${width}px`);
  await ctx.close();
}
{
  const { ctx, page, problems } = await open("full", 390);
  // filter chips
  const chips = page.locator('[role="group"][aria-label="Filter by sport"] button');
  ok((await chips.count()) >= 5, "filter: a chip per sport plus All");
  const all = await page.locator('[data-testid="activity-row"]').count();
  await chips.filter({ hasText: "Lap swimming" }).click();
  const swims = await page.locator('[data-testid="activity-row"]').count();
  ok(swims > 0 && swims < all, `filter: swims only (${swims} of ${all} rows)`);
  ok(/Pace/.test(await page.textContent("#view")) && /SWOLF/.test(await page.textContent("#view")), "filter: swim rows show pace and SWOLF");
  await page.click("text=Show all activities");
  ok((await page.locator('[data-testid="activity-row"]').count()) === all, "filter: show all restores the log");
  // older weeks fold
  const older = page.locator("#tr-older");
  ok((await older.count()) === 1 && (await older.getAttribute("open")) === null, "older weeks: fold exists and is closed");
  await older.locator("summary").first().click();
  ok((await older.locator('[data-testid="activity-row"]:visible').count()) === 0, "older weeks: each week is closed inside the fold");
  await older.locator("details summary").first().click();
  ok((await older.locator('[data-testid="activity-row"]:visible').count()) > 0, "older weeks: rows after opening one week");
  const wk = page.locator("details[id^=tr-wk-]");
  ok((await wk.first().getAttribute("open")) !== null && (await wk.nth(1).getAttribute("open")) === null, "log: this week open, last week closed");
  ok((await page.locator('[data-testid="answer"]').count()) === 1 && /Estimate/.test(await page.textContent('[data-testid="answer"]')) && /usual/.test(await page.textContent('[data-testid="answer-ratio"]')), "answer block: verdict, Estimate and the load ratio");
  // the sheet
  await page.locator('[data-testid="activity-row"]').first().click();
  await page.waitForSelector('[role="dialog"]');
  ok(/Heart rate|Training effect|Overview/.test(await page.textContent('[role="dialog"]')), "sheet: sections shown");
  await axe(page, "sheet open");
  await page.screenshot({ path: path.join(SHOTS, "training-sheet-390.png") });
  for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
  ok(await page.evaluate(() => !!document.activeElement.closest('[role="dialog"]')), "sheet: focus stays inside after 12 Tab presses");
  await page.keyboard.press("Escape");
  ok((await page.locator('[role="dialog"]').count()) === 0, "sheet: Escape closes it");
  ok(await page.evaluate(() => document.activeElement?.dataset?.testid === "activity-row"), "sheet: focus returns to the row");
  // a swim, a run and a strength session each have their sport's numbers
  await page.evaluate(() => document.querySelectorAll("#view details").forEach((d) => { d.open = true; }));
  for (const [name, expectText] of [["Pool Swim", /SWOLF/], ["Stockholm Running", /Pace/], ["Lower Body", /Hard sets|Sets/]]) {
    await page.locator('[data-testid="activity-row"]', { hasText: name }).first().click();
    await page.waitForSelector('[role="dialog"]');
    ok(expectText.test(await page.textContent('[role="dialog"]')), `sheet: ${name} shows its numbers`);
    if (name === "Stockholm Running") ok(/Zone 3/.test(await page.textContent('[role="dialog"]')), "sheet: run shows heart rate zones");
    if (name === "Lower Body") await page.screenshot({ path: path.join(SHOTS, "training-sheet-strength-390.png") });
    if (name === "Stockholm Running") await page.screenshot({ path: path.join(SHOTS, "training-sheet-run-390.png") });
    await page.keyboard.press("Escape");
  }
  // glance tile opens its fold
  await page.locator('[data-testid="glance-tile"]', { hasText: "Running VO2 max" }).click();
  ok(await page.evaluate(() => document.getElementById("tr-run-vo2").open), "glance: tile opens its chart fold");
  await page.waitForSelector("#tr-run-vo2 canvas");
  ok(true, "glance: chart drawn after opening");
  // range chips
  await page.locator('[role="group"][aria-label="Chart range"] button', { hasText: "30 days" }).click();
  ok((await page.locator('[role="group"][aria-label="Chart range"] button[aria-pressed="true"]').textContent()) === "30 days", "range: 30 days selected");
  await page.locator('[role="group"][aria-label="Chart range"] button', { hasText: "1 year" }).click();
  await page.waitForTimeout(300);
  ok(problems.length === 0, `behaviour: no console errors${problems.length ? ` -> ${problems.slice(0, 3).join(" | ")}` : ""}`);
  await ctx.close();
}
{
  const { ctx, page } = await open("full", 390, { forcedColors: "active" });
  ok(await noSideways(page), "forced colors: no sideways scroll");
  await page.screenshot({ path: path.join(SHOTS, "training-full-390-forced.png"), fullPage: true });
  await ctx.close();
}
{
  const { ctx, page, problems } = await open("full", 390, { reducedMotion: "no-preference" });
  await page.evaluate(() => document.querySelectorAll("#view details").forEach((d) => { d.open = true; }));
  await page.waitForTimeout(500);
  ok(problems.length === 0, "motion on: no console errors");
  await ctx.close();
}

await browser.close();
server.close();
console.log(failures ? `\n${failures} check(s) failed. Screenshots: ${SHOTS}` : `\nAll Training checks passed. Screenshots: ${SHOTS}`);
process.exit(failures ? 1 : 0);
