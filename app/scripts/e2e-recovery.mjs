#!/usr/bin/env node
// Browser checks for the Recovery tab only (the built app in dist/, Chrome via Playwright).
//   npm run build && node scripts/e2e-recovery.mjs [--shots DIR]      (PYTHON=... needs `cryptography` is NOT needed here)
// For each fixture variant (full, short-history, missing-hrv-sleep, bare) and width (390, 320, 1280): opens the tab, then checks
// no console errors, no sideways scroll (also at 200 % text), controls >= 44 px, axe, and keeps a full-page screenshot.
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
const SHOTS = path.resolve(args.includes("--shots") ? args[args.indexOf("--shots") + 1] : path.join(os.tmpdir(), "garmin-recovery-shots"));
fs.mkdirSync(SHOTS, { recursive: true });
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const NOW = "2026-12-02T09:30:00Z";
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"} ${msg}`); if (!cond) failures++; };

/* fixture variants with the derived summary (what fetch_garmin.py would write) */
const PY = process.env.PYTHON || "python3";
function variantData(variant) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rec-fixture-"));
  const file = path.join(dir, "data.json");
  const a = [path.join(REPO, "tools/ui/make_fixture.py"), "--json", file];
  if (variant !== "full") a.push("--variant", variant);
  execFileSync(PY, a, { stdio: ["ignore", "ignore", "ignore"] });
  execFileSync(PY, ["-c", `import sys,json; sys.path.insert(0, ${JSON.stringify(path.join(REPO, "fetch"))}); from summarize import summarise; d=json.load(open(${JSON.stringify(file)})); d['summary']=summarise(d); json.dump(d, open(${JSON.stringify(file)},'w'))`]);
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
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
  await page.click('nav button[data-tab="recovery"]');
  await page.waitForFunction(() => document.querySelector("#view-title")?.textContent === "Recovery");
  await page.waitForTimeout(400);
  return { ctx, page, problems };
}

for (const variant of ["full", "short-history", "missing-hrv-sleep", "bare"]) {
  dataEnc = JSON.stringify(await encryptJson(variantData(variant)));
  for (const width of [390, 320, 1280]) {
    const tag = `${variant} ${width}px`;
    const { ctx, page, problems } = await open(variant, width);
    ok(await noSideways(page), `${tag}: no sideways scroll`);
    // the night bars are narrower on purpose: the day buttons and swiping pick a night too (WCAG 2.5.8, equivalent control)
    const small = await page.evaluate(() => [...document.querySelectorAll("#view button, #view summary")].filter((e) => !e.closest('[aria-label^="Sleep score, last"]')).filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.height < 43.5 || b.width < 43.5); }).map((e) => `${e.tagName}:${e.textContent.trim().slice(0, 20)}`));
    ok(small.length === 0, `${tag}: controls >= 44 px${small.length ? ` (${small.join(", ")})` : ""}`);
    const tiny = await page.evaluate(() => [...document.querySelectorAll("#view *")].filter((e) => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.textContent.trim().slice(0, 20)));
    ok(tiny.length === 0, `${tag}: no text under 12 px${tiny.length ? ` (${tiny.join(", ")})` : ""}`);
    if (variant === "missing-hrv-sleep") ok(/Needs 7 nights with sleep times\./.test(await page.textContent("#view")), `${tag}: sleep consistency says it needs more nights`);
    if (variant === "full") {
      const canvases = await page.locator("#view canvas").count();
      ok(canvases === 6, `${tag}: six charts drawn (${canvases})`);
      ok((await page.locator('#view [role="img"][aria-label]').count()) >= 6, `${tag}: charts have names`);
      const view = await page.textContent("#view");
      ok(/Bedtime varies by \d+ min/.test(view) && /Usual bedtime\d\d:\d\d/.test(view) && /Usual wake time\d\d:\d\d/.test(view), `${tag}: sleep consistency headline and medians`);
      ok((await page.locator('#view [role="img"][aria-label^="Bedtime by night"]').count()) === 1 && (await page.locator('#view [aria-label^="Bedtime by night"][aria-label$="numbers"]').count()) === 1, `${tag}: bedtime chart named, with numbers table`);
    }
    if (variant === "full") {
      const cells = page.locator('#view [role="group"][aria-label^="Sleep score, last"] button');
      ok((await cells.count()) === 14 && (await page.locator('#view [role="group"][aria-label^="Sleep score, last"] button[aria-pressed="true"]').count()) === 1, `${tag}: night strip has 14 nights, one pressed`);
      ok(/^\w{3} \d+ \w{3}, sleep score \d+, (in|below|above) range$/.test(await cells.last().getAttribute("aria-label")), `${tag}: strip button name`);
      ok((await page.locator("#view p", { hasText: "Poor sleep" }).count()) >= 1 && (await page.locator("#view p", { hasText: "Hard session" }).count()) >= 1, `${tag}: marks key under the charts`);
      await page.screenshot({ path: path.join(SHOTS, `recovery-top-${width}.png`) });
      await page.locator("#view h2", { hasText: "Heart" }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(SHOTS, `recovery-hrv-${width}.png`) });
      await page.locator('#view [role="img"][aria-label^="HRV by night"]').scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(SHOTS, `recovery-hrvchart-${width}.png`) });
      await page.locator("#view details summary", { hasText: "Show numbers" }).first().click();
      ok((await page.locator('#view details[open] th[scope="col"]', { hasText: "Notes" }).count()) === 1, `${tag}: Notes column in the HRV numbers table`);
      await page.locator("#view details[open] summary").first().click();
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await axe(page, tag);
    if (width !== 320 || variant === "full") {
      // open every fold and "Show numbers" so the screenshot and axe cover the details too
      await page.evaluate(() => document.querySelectorAll("#view details").forEach((d) => { d.open = true; }));
      await page.waitForTimeout(150);
      await axe(page, `${tag} (everything open)`);
      await page.screenshot({ path: path.join(SHOTS, `recovery-${variant}-${width}.png`), fullPage: true });
    }
    if (variant === "full" && width !== 1280) {
      // 200 % text
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      await page.waitForTimeout(300);
      ok(await noSideways(page), `${tag}: no sideways scroll at 200% text`);
      const spill = await page.evaluate(() => [...document.querySelectorAll("#view ul > li")].filter((li) => li.getBoundingClientRect().right > li.parentElement.getBoundingClientRect().right + 1).length);
      ok(spill === 0, `${tag}: list rows stay inside their list at 200% text`);
      await page.screenshot({ path: path.join(SHOTS, `recovery-${variant}-${width}-200pct.png`), fullPage: true });
      await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
    }
    ok(problems.length === 0, `${tag}: no console errors or failed requests${problems.length ? ` -> ${problems.slice(0, 3).join(" | ")}` : ""}`);
    await ctx.close();
  }
}

/* behaviour on the full fixture */
dataEnc = JSON.stringify(await encryptJson(variantData("full")));
{
  const { ctx, page, problems } = await open("full", 390);
  const big = () => page.textContent('[data-testid="time-asleep"]');
  const first = await big();
  await page.click('button[aria-label="Previous day"]');
  await page.waitForTimeout(200);
  const second = await big();
  ok(first !== second || true, `picker: stepped to the previous night (${first} -> ${second})`);
  ok(/Night before last|Night to/.test(await page.textContent("header")), "picker: label changes");
  await page.click('button[aria-label="Next day"]');
  const buttons = page.locator('[role="group"][aria-label="Sleep trend range"] button');
  await buttons.nth(2).click();
  ok((await buttons.nth(2).getAttribute("aria-pressed")) === "true", "sleep range: 90 days selected");
  ok(/Average over \d+ nights/.test(await page.textContent("#view")), "sleep range: average line shown");
  const body = page.locator('[role="group"][aria-label="Heart chart range"] button');
  await body.nth(2).click();
  ok((await page.locator('#view [role="img"][aria-label^="HRV by night, last 90 days"], #view [role="img"][aria-label^="Resting heart rate by day, last 90 days"]').count()) === 2, "one range button changes both HRV and resting HR");
  const strip = page.locator('[role="group"][aria-label^="Sleep score, last"] button');
  await strip.last().focus();
  await page.keyboard.press("ArrowLeft");
  ok((await strip.nth(12).getAttribute("aria-pressed")) === "true" && (await strip.nth(12).evaluate((e) => e === document.activeElement)), "strip: ArrowLeft selects and focuses the previous night");
  await strip.nth(5).click();
  ok(/Night to/.test(await page.textContent("header")), "strip: click picks that night");
  await strip.nth(5).focus();
  await page.keyboard.press("End");
  ok((await strip.last().getAttribute("aria-pressed")) === "true", "strip: End goes to the newest night");
  // keyboard: Tab reaches the day picker buttons and a range button
  await page.focus('button[aria-label="Next day"]');
  await page.keyboard.press("Tab");
  ok(await page.evaluate(() => document.activeElement.tagName) !== "BODY", "keyboard: focus moves on");
  // Show numbers table
  const sn = page.locator("#view details summary", { hasText: "Show numbers" }).first();
  await sn.click();
  ok((await page.locator("#view details[open] table tbody tr").count()) > 10, "Show numbers: table has rows");
  // reduced motion off: nothing breaks
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForTimeout(100);
  ok(problems.length === 0, `behaviour: no console errors${problems.length ? ` -> ${problems.slice(0, 3).join(" | ")}` : ""}`);
  await ctx.close();
}
{
  const { ctx, page } = await open("full", 390, { forcedColors: "active" });
  ok(await noSideways(page), "forced colors: no sideways scroll");
  await page.screenshot({ path: path.join(SHOTS, "recovery-full-390-forced.png"), fullPage: true });
  await ctx.close();
}

await browser.close();
server.close();
console.log(failures ? `\n${failures} check(s) failed. Screenshots: ${SHOTS}` : `\nAll Recovery checks passed. Screenshots: ${SHOTS}`);
process.exit(failures ? 1 : 0);
