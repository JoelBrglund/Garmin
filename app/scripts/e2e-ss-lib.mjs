// Shared harness of e2e-schedule.mjs and e2e-strength.mjs: fixture variants with `summary`, a static server for dist/ under
// /Garmin/, Chrome via Playwright, and the generic checks (axe, sideways scroll, 44 px targets, type size).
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
export const NOW = "2026-12-02T09:30:00Z";
export const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

let failures = 0;
export const ok = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"} ${msg}`); if (!cond) failures++; };
export const failed = () => failures;

const PY = process.env.PYTHON || "python3";
const SUMMARISE = `import json,sys; sys.path.insert(0, sys.argv[1]); from summarize import summarise
d=json.load(open(sys.argv[2])); d["summary"]=summarise(d, "2026-12-02"); json.dump(d, open(sys.argv[2], "w"), allow_nan=False)`;
/** The synthetic fixture (or a make_fixture.py --variant) with `summary` attached, as fetch_garmin.py would write it. */
export function variantData(variant) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-fixture-"));
  const file = path.join(dir, "data.json");
  execFileSync(PY, [path.join(REPO, "tools/ui/make_fixture.py"), "--json", file, ...(variant === "full" || variant === "no-summary" ? [] : ["--variant", variant])], { stdio: ["ignore", "ignore", "inherit"] });
  execFileSync(PY, ["-c", SUMMARISE, path.join(REPO, "fetch"), file], { stdio: ["ignore", "inherit", "inherit"] });
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.rmSync(dir, { recursive: true, force: true });
  if (variant === "no-summary") delete d.summary;
  return { ...d, generatedAt: "2026-12-02T09:20:00Z" };
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webmanifest": "application/manifest+json", ".png": "image/png", ".woff2": "font/woff2", ".txt": "text/plain" };
let dataEnc = "{}";
export const setDataEnc = async (data) => { dataEnc = JSON.stringify(await encryptJson(data)); };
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
export const BASE = `http://127.0.0.1:${server.address().port}/Garmin/`;
export const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
export async function finish(label, shots) {
  await browser.close();
  server.close();
  console.log(failures ? `\n${failures} check(s) failed. Screenshots: ${shots}` : `\nAll ${label} checks passed. Screenshots: ${shots}`);
  process.exit(failures ? 1 : 0);
}

/** Opens the app, unlocks, and goes to `tab`. `saved` = { key: jsonString } put into localStorage before the page loads. */
export async function open(tab, width, { saved = null, height = 844, now = NOW, seen = true, blockSeen = false, ...extra } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce", locale: "en-GB", timezoneId: "Europe/Stockholm", serviceWorkers: "block", ...extra });
  const page = await ctx.newPage();
  const problems = [];
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/Service Worker registration blocked/.test(m.text())) problems.push(`console.${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`); });
  if (saved) await page.addInitScript((kv) => { for (const [k, v] of Object.entries(kv)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, saved);
  if (seen) await page.addInitScript(() => { try { if (localStorage.getItem("monthly-seen") === null) localStorage.setItem("monthly-seen", "2026-11"); } catch { /* none */ } });
  if (blockSeen) await page.addInitScript(() => { for (const fn of ["getItem", "setItem"]) { const real = Storage.prototype[fn]; Storage.prototype[fn] = function (k, ...r) { if (k === "monthly-seen") throw new Error("blocked"); return real.call(this, k, ...r); }; } });
  await page.clock.setFixedTime(now);
  await page.goto(BASE);
  await page.fill("#pass", PASSPHRASE);
  await page.uncheck("#remember");
  await page.click("#unlock-btn");
  await page.waitForSelector("#app #view > *", { timeout: 15000 });
  const tabBtn = page.locator(`nav button[data-tab="${tab}"]`);
  if (await tabBtn.count()) {
    await tabBtn.first().click();
    await page.waitForFunction((t) => document.querySelector("#view")?.dataset.tab === t, tab);
  }
  await page.waitForTimeout(350);
  return { ctx, page, problems };
}

export async function axe(page, label) {
  await page.evaluate(AXE);
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] }));
  ok(r.violations.length === 0, `axe: ${label}${r.violations.length ? ` -> ${r.violations.map((v) => `${v.id}(${v.nodes.length}): ${v.nodes[0].target} ${v.nodes[0].failureSummary?.split("\n")[1] || ""}`).join("; ")}` : ""}`);
}
export const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
export const smallTargets = (page) => page.evaluate(() => [...document.querySelectorAll("#view button, #view summary, #view select, #view [role=button]")]
  .filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (b.height < 43.5 || b.width < 43.5) && !e.closest("[hidden]"); })
  .map((e) => `${e.tagName}:${(e.getAttribute("aria-label") || e.textContent).trim().slice(0, 24)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
export const tinyText = (page) => page.evaluate(() => [...document.querySelectorAll("#view *")].filter((e) => e.children.length === 0 && e.textContent.trim() && !e.closest("canvas") && parseFloat(getComputedStyle(e).fontSize) < 12 && e.getBoundingClientRect().width > 2).map((e) => e.textContent.trim().slice(0, 20)));
export const badText = (page) => page.evaluate(() => /\bNaN\b|undefined|\[object|Infinity/.test(document.querySelector("#view").innerText));
/** Contrast of every visible text node against the page (computed, ignores gradients) */
export const readCells = (page, sel) => page.$$eval(sel, (els) => els.map((e) => e.textContent.trim()));
