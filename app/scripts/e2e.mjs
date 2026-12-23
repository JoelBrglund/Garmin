#!/usr/bin/env node
// End-to-end checks of the BUILT app (app/dist) in Chrome via Playwright (global install, as in tools/ui/snapshot.mjs).
//   npm run build && npm run e2e          (also: --shots DIR to keep screenshots, default $TMPDIR/garmin-app-shots)
// Serves dist/ under /Garmin/ (like GitHub Pages) with an encrypted synthetic fixture and a mocked GitHub API.
// Covers: wrong passphrase, unlock, four tabs by click and keyboard at 390 and 1280 px, remember/lock, refresh flow
// (branch 200/304/404, workflow dispatch, expired key), axe accessibility, no console errors or CSP violations,
// offline reload through the service worker.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PASSPHRASE, encryptJson, makeFixtureJson } from "./fixture.mjs";

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require("playwright"); } catch { /* fall through */ }
  return require(path.join(execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(), "playwright"));
}
const { chromium } = loadPlaywright();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, "../dist");
const args = process.argv.slice(2);
const SHOTS = path.resolve(args.includes("--shots") ? args[args.indexOf("--shots") + 1] : path.join(os.tmpdir(), "garmin-app-shots"));
fs.mkdirSync(SHOTS, { recursive: true });
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const NOW = "2026-12-02T09:30:00Z";
const TABS = [["today", "Today"], ["recovery", "Recovery"], ["training", "Training"], ["schedule", "Schedule"]];
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"} ${msg}`); if (!cond) failures++; };

/* ---------- server: dist/ at /Garmin/, data.enc from a mutable variable ---------- */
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

/* ---------- data ---------- */
const fixture = makeFixtureJson();
const withRefresh = (d, generatedAt) => ({ ...d, generatedAt, refresh: { token: "tok", repo: "o/r", workflow: "update.yml", ref: "main" } });
const base = withRefresh(fixture, "2026-12-02T09:20:00Z");
dataEnc = JSON.stringify(await encryptJson(fixture));

/* ---------- browser helpers ---------- */
const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
const problems = [];
async function newPage(ctxOpts = {}, width = 390) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: "reduce", locale: "en-GB", timezoneId: "Europe/Stockholm", serviceWorkers: "block", ...ctxOpts });
  const page = await ctx.newPage();
  const tag = `w${width}`;
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(`${tag} console.${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`${tag} pageerror: ${e.message}`));
  page.on("requestfailed", (r) => { if (!ctxOpts.offline) problems.push(`${tag} request failed: ${r.url()} ${r.failure()?.errorText}`); });
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().includes("api.github.com")) problems.push(`${tag} HTTP ${r.status()}: ${r.url()}`); });
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => { try { if (localStorage.getItem("monthly-seen") === null) localStorage.setItem("monthly-seen", "2026-11"); } catch { /* none */ } }); // the monthly sheet is checked in e2e-monthly.mjs
  return { ctx, page };
}
async function unlock(page, pass = PASSPHRASE, remember = false) {
  await page.goto(BASE);
  await page.fill("#pass", pass);
  if (!remember) await page.uncheck("#remember");
  await page.click("#unlock-btn");
}
const waitApp = (page) => page.waitForSelector("#app #view [data-placeholder], #app #view > *", { timeout: 15000 });
const title = (page) => page.textContent("#view-title");
async function axe(page, label) {
  await page.evaluate(AXE);
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] }));
  const bad = r.violations.filter((v) => v.id !== "region" || true);
  ok(bad.length === 0, `axe: ${label}${bad.length ? ` -> ${bad.map((v) => `${v.id}(${v.nodes.length}): ${v.nodes[0].target}`).join("; ")}` : ""}`);
}

/* ---------- 1. lock screen, wrong passphrase, unlock ---------- */
{
  const { ctx, page } = await newPage();
  await page.goto(BASE);
  await page.waitForSelector("#lock");
  ok(await page.isVisible("#lock") && !(await page.$("#app")), "lock screen is shown first, no app markup");
  await axe(page, "lock screen");
  await page.fill("#pass", "definitely wrong");
  await page.click("#unlock-btn");
  await page.waitForFunction(() => document.querySelector("#lock-error")?.textContent.length > 0);
  ok(/Wrong passphrase/.test(await page.textContent("#lock-error")) && !(await page.$("#app")), "wrong passphrase is rejected with a message");
  ok((await page.evaluate(() => localStorage.getItem("garmin-dashboard-pass"))) === null, "wrong passphrase is not remembered");
  await page.fill("#pass", PASSPHRASE);
  await page.uncheck("#remember");
  await page.click("#unlock-btn");
  await waitApp(page);
  ok((await title(page)) === "Today", "correct passphrase opens Today");
  ok((await page.evaluate(() => localStorage.getItem("garmin-dashboard-pass"))) === null, "'Remember' unchecked stores nothing");
  await ctx.close();
}

/* ---------- 2. tabs by click and keyboard at both widths, screenshots, axe ---------- */
for (const width of [390, 1280]) {
  const { ctx, page } = await newPage({}, width);
  await unlock(page);
  await waitApp(page);
  const onTop = await page.evaluate(() => getComputedStyle(document.querySelector("nav")).position === "static" && document.querySelector("nav").getBoundingClientRect().top < 100);
  ok(onTop === (width >= 900), `${width}px: navigation is a ${width >= 900 ? "row at the top" : "bottom bar"}`);
  for (const [id, label] of TABS) {
    await page.click(`nav button[data-tab="${id}"]`);
    ok((await title(page)) === label && (await page.getAttribute(`nav button[data-tab="${id}"]`, "aria-current")) === "page", `${width}px: click opens ${label}`);
    const box = await page.locator(`nav button[data-tab="${id}"]`).boundingBox();
    ok(box.height >= 44 && box.width >= 44, `${width}px: ${label} tab target >= 44 px (${Math.round(box.width)}x${Math.round(box.height)})`);
  }
  // keyboard: focus a tab button, Space/Enter activates; Tab order reaches every tab
  for (const [id, label] of TABS.slice().reverse()) {
    await page.focus(`nav button[data-tab="${id}"]`);
    await page.keyboard.press(id === "recovery" ? "Space" : "Enter");
    ok((await title(page)) === label, `${width}px: keyboard opens ${label}`);
  }
  await page.focus("#lock-btn");
  const reached = new Set();
  for (let i = 0; i < 12; i++) { await page.keyboard.press("Tab"); const t = await page.evaluate(() => document.activeElement?.dataset?.tab); if (t) reached.add(t); }
  ok(reached.size === TABS.length, `${width}px: Tab key reaches all tabs (${[...reached].join(",")})`);
  await page.click('nav button[data-tab="today"]');
  await page.mouse.move(width - 2, 2);
  await page.screenshot({ path: path.join(SHOTS, `shell-${width}.png`) });
  for (const [id, label] of TABS) { await page.click(`nav button[data-tab="${id}"]`); await axe(page, `${width}px ${label}`); }
  // components gallery: sheet focus handling, chart, CSP
  await page.goto(`${BASE}#components`);
  await page.reload();
  await page.fill("#pass", PASSPHRASE); await page.uncheck("#remember"); await page.click("#unlock-btn");
  await page.waitForSelector(".u-over", { timeout: 15000 });
  await page.screenshot({ path: path.join(SHOTS, `gallery-${width}.png`), fullPage: true });
  await axe(page, `${width}px components gallery`);
  const opener = page.getByRole("button", { name: "Open sheet" });
  await opener.focus(); await page.keyboard.press("Enter");
  await page.waitForSelector('[role="dialog"]');
  const inside = async () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  const trapped = []; for (let i = 0; i < 4; i++) { await page.keyboard.press("Tab"); trapped.push(await inside()); }
  ok(await inside() && trapped.every(Boolean), `${width}px: sheet traps focus`);
  await page.keyboard.press("Escape");
  ok(!(await page.$('[role="dialog"]')) && (await page.evaluate(() => document.activeElement?.textContent)) === "Open sheet", `${width}px: Escape closes the sheet and focus returns to its opener`);
  await page.locator("summary", { hasText: "Show numbers" }).click();
  ok((await page.locator("table tbody tr").count()) === 30, `${width}px: "Show numbers" lists the 30 points`);
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), `${width}px: no sideways scroll`);
  await ctx.close();
}

/* ---------- 3. remember / lock ---------- */
{
  const { ctx, page } = await newPage();
  await unlock(page, PASSPHRASE, true);
  await waitApp(page);
  await page.reload();
  await waitApp(page);
  ok(!(await page.$("#lock")), "remembered passphrase unlocks on reload");
  await page.click("#lock-btn");
  await page.getByRole("button", { name: "Cancel" }).click();
  ok(!(await page.$("#lock")) && !(await page.$('[role="dialog"]')), "lock button asks first; Cancel keeps the app open");
  await page.click("#lock-btn");
  await page.getByRole("button", { name: "Lock and forget passphrase" }).click();
  await page.waitForSelector("#lock");
  await page.reload();
  await page.waitForSelector("#lock");
  ok(true, "lock button forgets the passphrase");
  await page.evaluate((p) => localStorage.setItem("garmin-dashboard-pass", p), "an old passphrase");
  await page.reload();
  await page.waitForSelector("#lock-error");
  await page.waitForFunction(() => /Passphrase changed/.test(document.querySelector("#lock-error")?.textContent || ""));
  ok(true, "a remembered passphrase that no longer works is dropped with a message");
  await ctx.close();
}

/* ---------- 4. refresh flow against mocked GitHub endpoints ---------- */
{
  const { ctx, page } = await newPage();
  dataEnc = JSON.stringify(await encryptJson(base));
  const calls = [];
  let branch = "404", runs = [{ status: "completed", conclusion: "success", created_at: "2026-12-01T00:00:00Z" }], actionsStatus = 200, newBlob = null;
  await ctx.route("https://api.github.com/**", async (route) => {
    const u = new URL(route.request().url()), m = route.request().method();
    calls.push(`${m} ${u.pathname}${u.search}`);
    if (u.pathname.endsWith("/contents/data.enc")) {
      if (branch === "404") return route.fulfill({ status: 404, body: "{}" });
      if (branch === "304" && route.request().headers()["if-none-match"] === '"v2"') return route.fulfill({ status: 304 });
      return route.fulfill({ status: 200, headers: { etag: '"v2"', "content-type": "application/json" }, body: JSON.stringify(newBlob) });
    }
    if (actionsStatus !== 200) return route.fulfill({ status: actionsStatus, body: "{}" });
    if (m === "POST") { dataEnc = JSON.stringify(newBlob); return route.fulfill({ status: 204 }); } // the new site copy is "published"
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ workflow_runs: runs }) });
  });
  await unlock(page);
  await waitApp(page);
  const status = () => page.textContent("#refresh-status");
  const settled = (re, ms = 20000) => page.waitForFunction((s) => new RegExp(s).test(document.querySelector("#refresh-status")?.textContent || ""), re.source, { timeout: ms })
    .catch(async (e) => { console.log(`status was: "${await status()}"; api calls: ${calls.join(" | ")}`); throw e; });

  // (a) branch 404 -> falls back to the website copy (unchanged) -> starts the workflow -> polls the website copy -> new data
  newBlob = await encryptJson(withRefresh(fixture, "2026-12-02T09:29:00Z"));
  await page.click("#refresh-btn");
  await page.waitForFunction(() => document.querySelector("#refresh-btn")?.getAttribute("aria-busy") === "true");
  await settled(/Updated with the latest data/);
  ok(calls.some((c) => c.startsWith("POST") && c.includes("/dispatches")), "refresh: branch 404 -> workflow dispatched");
  ok(calls.filter((c) => c.includes("/contents/data.enc?ref=data")).length === 1, "refresh: a missing data branch is asked once, then the website copy is used");
  ok((await page.getAttribute("#refresh-btn", "aria-busy")) === null, "refresh: busy state cleared");
  // (b) 304: nothing changed -> no decrypt, 'already up to date' because the data is only a minute old
  branch = "304";
  calls.length = 0;
  await page.click("#refresh-btn");
  await settled(/Already up to date. Garmin was checked a few minutes ago/);
  ok(calls.some((c) => c.includes("ref=data")) && !calls.some((c) => c.startsWith("POST")), "refresh: branch 304 -> up to date, no workflow started");
  // (c) 200 with a newer blob straight from the branch (no dispatch)
  newBlob = await encryptJson(withRefresh(fixture, "2026-12-02T09:29:30Z"));
  branch = "200"; calls.length = 0;
  await page.click("#refresh-btn");
  await settled(/Updated with the latest data/);
  ok(!calls.some((c) => c.startsWith("POST")), "refresh: newer data on the branch is used without starting a workflow");
  // (d) expired key
  dataEnc = JSON.stringify(await encryptJson(withRefresh(fixture, "2026-12-02T08:00:00Z")));
  await page.reload();
  await page.fill("#pass", PASSPHRASE); await page.uncheck("#remember"); await page.click("#unlock-btn"); await waitApp(page);
  branch = "404"; actionsStatus = 401;
  await page.click("#refresh-btn");
  await settled(/refresh key has expired/);
  ok(await page.evaluate(() => document.querySelector("#refresh-status").classList.contains("error") || /error/.test(document.querySelector("#refresh-status").className)), "refresh: expired key shown as an error");
  await ctx.close();
}

/* ---------- 5. service worker: offline reload after the first visit ---------- */
{
  dataEnc = JSON.stringify(await encryptJson(fixture));
  const { ctx, page } = await newPage({ serviceWorkers: "allow" });
  await unlock(page, PASSPHRASE, true);
  await waitApp(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the worker
  await waitApp(page);
  ok(await page.evaluate(() => !!navigator.serviceWorker.controller), "service worker controls the page");
  const cached = await page.evaluate(async () => { const keys = await caches.keys(); return { keys, n: (await (await caches.open(keys[0])).keys()).length }; });
  ok(cached.keys.length === 1 && /^garmin-[0-9a-f]{10}$/.test(cached.keys[0]) && cached.n >= 8, `precache filled (${cached.keys[0]}, ${cached.n} files)`);
  await ctx.setOffline(true);
  await page.reload();
  await waitApp(page);
  ok((await title(page)) === "Today", "offline reload opens the app with the last data (remembered passphrase)");
  await page.click('nav button[data-tab="schedule"]');
  ok((await title(page)) === "Schedule", "offline: tabs still work");
  await ctx.setOffline(false);
  await ctx.close();
}

await browser.close();
server.close();
const real = problems.filter((p) => !/the server responded with a status of (401|404)|Service Worker registration blocked by Playwright/.test(p));
ok(real.length === 0, `no console errors, CSP violations or failed requests${real.length ? `:\n  ${[...new Set(real)].join("\n  ")}` : ""}`);
console.log(`screenshots: ${SHOTS}`);
process.exit(failures ? 1 : 0);
