#!/usr/bin/env node
/* UI regression snapshots for the Garmin dashboard (see README.md).

   node tools/ui/snapshot.mjs --record   write the baseline to tools/ui/baseline/ (deliberate, visible change only)
   node tools/ui/snapshot.mjs --check    re-render and compare with the baseline; exit code 1 on any difference

   Options: --site-src DIR (site folder to test, default ./site; use app/dist for the rebuilt app, see below), --out DIR (where --check writes the new
   renders of failing snapshots), --only TEXT (only snapshots whose name contains TEXT; check only).
   Profiles: a folder without app.js (a Vite build, e.g. --site-src app/dist) is tested with the "app" profile: its tabs
   (today, recovery, training, schedule, strength), no tab-specific interactions yet, and its own baseline folder
   tools/ui/baseline-app/. The default (site/) keeps the old tabs, interactions and tools/ui/baseline/.
   Everything runs on a synthetic fixture (make_fixture.py) in a scratch copy of the site; no network. */
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require("playwright"); } catch { /* fall through */ }
  const root = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
  return require(path.join(root, "playwright"));
}
const { chromium } = loadPlaywright();

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const RECORD = args.includes("--record"), CHECK = args.includes("--check");
if (RECORD === CHECK) { console.error("Use exactly one of --record or --check (see tools/ui/README.md)."); process.exit(2); }
const SITE_SRC = path.resolve(opt("--site-src", path.join(REPO, "site")));
const APP = !fs.existsSync(path.join(SITE_SRC, "app.js")); // a Vite build (app/dist) instead of the old site/
const BASELINE = path.join(HERE, APP ? "baseline-app" : "baseline");
const ONLY = opt("--only", "");
const OUT = path.resolve(opt("--out", path.join(os.tmpdir(), "garmin-ui-actual")));
const PIXEL_TOLERANCE = 8; // per channel, out of 255
const PASSPHRASE = "test passphrase 1234";

const SCHEMES = ["dark"], WIDTHS = [390, 1280]; // the app is dark only; the scheme stays in the snapshot names (dark-390/...)
const TABS = APP
  ? [["today", "Today"], ["recovery", "Recovery"], ["training", "Training"], ["schedule", "Schedule"], ["strength", "Strength"]]
  : [["today", "Today"], ["sleep", "Sleep"], ["activities", "Activities"], ["trends", "Fitness"], ["schedule", "Schedule"], ["strength", "Strength"]];
// Full-page PNGs for every tab at phone and desktop width; DOM + layout digest cover the rest.
const wantPng = () => true;

/* ---------- static server ---------- */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".enc": "application/json", ".svg": "image/svg+xml" };
function serve(root) {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = path.join(root, p.endsWith("/") ? p + "index.html" : p);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

/* ---------- page-side helpers ---------- */
const INIT = () => {
  const FIXED = Date.UTC(2026, 11, 2, 9, 30, 0); // 2 Dec 2026 10:30 Stockholm, the fixture's "now"
  const RealDate = Date;
  class FixedDate extends RealDate { constructor(...a) { if (a.length === 0) super(FIXED); else super(...a); } static now() { return FIXED; } }
  window.Date = FixedDate;
  let s = 123456789;
  Math.random = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

// One line per element: tag, class, rounded box and the computed values most likely to change when CSS changes.
const DIGEST = () => {
  const props = ["color", "backgroundColor", "fontSize", "fontWeight", "fontFamily", "lineHeight", "display", "position", "padding", "margin", "border", "borderRadius",
    "boxShadow", "opacity", "gap", "gridTemplateColumns", "flexDirection", "textAlign", "fill", "stroke", "strokeWidth", "transform", "width", "height", "zIndex"];
  const out = [];
  const els = [...document.querySelectorAll("body *")].filter((e) => !e.closest("#lock") && (!e.closest("#sheet") || !document.getElementById("sheet").hidden));
  for (const e of els) {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    out.push([e.tagName, e.className && e.className.baseVal === undefined ? e.className : "", [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(","), props.map((p) => cs[p]).join("|")].join(" "));
  }
  return out.join("\n").replace(/#cg\d+/g, "#cgN"); // gradient ids come from a counter that depends on how often charts redraw
};

const sha = (s) => createHash("sha1").update(s).digest("hex").slice(0, 16);
const normalise = (html) => html
  .replace(/\bcg\d+\b/g, "cgN") // chart gradient ids come from a counter
  .replace(/></g, ">\n<");

async function domOf(page) {
  const html = await page.evaluate(() => {
    const part = (label, el) => (el ? `<!-- ${label} -->\n${el.outerHTML}` : "");
    const sheet = document.getElementById("sheet");
    return [part("topbar", document.querySelector(".topbar, #app > header")), part("warnings", document.getElementById("warnings")), part("view", document.getElementById("view")),
      part("tabbar", document.querySelector(".tabbar, #app > nav")), sheet && !sheet.hidden ? part("sheet", sheet) : "<!-- sheet closed -->"].join("\n");
  });
  const digest = await page.evaluate(DIGEST);
  if (process.env.UI_DUMP_DIGEST) fs.appendFileSync(process.env.UI_DUMP_DIGEST, `@@${page.__name || ""}\n${digest}\n`);
  return `${normalise(html)}\n<!-- layout+style digest: ${sha(digest)} (${digest.split("\n").length} elements) -->\n`;
}

/* ---------- one browser context = one colour scheme and width ---------- */
async function runCombo(browser, base, scheme, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, colorScheme: scheme, reducedMotion: "reduce",
    locale: "en-GB", timezoneId: "Europe/Stockholm", serviceWorkers: "block" });
  await ctx.addInitScript(INIT);
  const problems = [], shots = [];
  const watch = (page, tag) => {
    page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/Service Worker registration blocked by Playwright/.test(m.text())) problems.push(`${scheme}-${width} ${tag} console.${m.type()}: ${m.text()}`); });
    page.on("pageerror", (e) => problems.push(`${scheme}-${width} ${tag} pageerror: ${e.message}`));
    page.on("requestfailed", (r) => problems.push(`${scheme}-${width} ${tag} request failed: ${r.url()} ${r.failure()?.errorText}`));
    page.on("response", (r) => { if (r.status() >= 400) problems.push(`${scheme}-${width} ${tag} HTTP ${r.status()}: ${r.url()}`); });
    page.on("request", (r) => { if (!r.url().startsWith(base)) problems.push(`${scheme}-${width} ${tag} outside request: ${r.url()}`); });
  };
  const openApp = async (tag) => {
    const page = await ctx.newPage();
    watch(page, tag);
    await page.goto(base + "/");
    await page.fill("#pass", PASSPHRASE);
    await page.uncheck("#remember"); // otherwise the passphrase is stored and the next page skips the lock screen
    await page.click("#unlock-btn");
    await page.waitForFunction(() => document.getElementById("app") && !document.getElementById("app").hidden && document.querySelector("#view").children.length > 0);
    return page;
  };
  const settle = async (page) => {
    await page.evaluate(() => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); window.scrollTo(0, 0); });
    await page.mouse.move(width - 2, 2);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  const take = async (page, name, png = false) => {
    await settle(page);
    page.__name = `${scheme}-${width}/${name}`;
    const s = { name: page.__name, dom: await domOf(page) };
    if (png) { // a screenshot that matches the one right after it = nothing was still painting
      let prev = await page.screenshot({ fullPage: true });
      for (let i = 0; i < 8; i++) {
        await page.waitForTimeout(60);
        const next = await page.screenshot({ fullPage: true });
        if (next.equals(prev)) break;
        prev = next;
      }
      s.png = prev;
    }
    shots.push(s);
  };
  const tab = async (page, id) => { await page.click(`nav button[data-tab="${id}"]`); await page.waitForFunction((t) => document.getElementById("view").dataset.tab === t, id); };
  const openAll = (page) => page.evaluate(() => document.querySelectorAll("#view details").forEach((d) => { d.open = true; }));

  // (a) every tab, plus the same tab with every <details> opened
  const page = await openApp("tabs");
  for (const [id] of TABS) {
    await tab(page, id);
    await take(page, id, wantPng(scheme, width));
    await openAll(page);
    await take(page, `${id}--all-open`);
  }
  await page.close();
  if (APP) { await ctx.close(); return { shots, problems }; } // the rebuilt tabs add their own interaction snapshots as they are built

  // (b) interactions, on a fresh page (fresh state and an empty localStorage)
  const p = await openApp("interactions");
  const click = async (sel, nth = 0) => { await p.locator(sel).nth(nth).click(); };
  await tab(p, "today");
  await p.locator("#view details > summary", { hasText: "Show details" }).first().click();
  await take(p, "i-today-details-open");
  await tab(p, "today");
  await click('.daypicker button[aria-label="Previous day"]');
  await take(p, "i-today-previous-day");
  await click('.daypicker button[aria-label="Previous day"]');
  await click('.daypicker button[aria-label="Previous day"]');
  await take(p, "i-today-3-days-back");
  await tab(p, "activities");
  await take(p, "i-activities-start");
  await p.locator("#view details > summary", { hasText: "Show older weeks" }).first().click();
  await take(p, "i-activities-show-all");
  for (const [label, key] of [["Lap swimming", "swim"], ["Treadmill running", "run"], ["Strength training", "strength"], ["Indoor cycling", "bike"], ["Bouldering", "climb"]]) {
    await tab(p, "activities");
    await p.locator("#view .chip", { hasText: label }).first().click();
    await take(p, `i-activities-filter-${key}`);
    await p.locator("#view .act").first().click();
    await p.waitForFunction(() => !document.getElementById("sheet").hidden);
    await take(p, `i-activity-detail-${key}`, key === "swim" && wantPng(scheme, width));
    await p.click("#sheet-close");
  }
  await tab(p, "today");
  await p.locator("#view .act").first().click();
  await take(p, "i-activity-detail-today-first");
  await p.keyboard.press("Escape");
  await tab(p, "sleep");
  await click('.daypicker button[aria-label="Previous day"]');
  await take(p, "i-sleep-previous-night");
  await p.locator("#view details > summary", { hasText: "Show numbers" }).first().click();
  await take(p, "i-sleep-show-numbers");
  await tab(p, "trends");
  await p.locator("#view details > summary", { hasText: "Show numbers" }).first().click();
  await take(p, "i-fitness-show-numbers");
  await p.locator("#view [data-range]").nth(1).click();
  await take(p, "i-fitness-range-2");
  await p.locator("#view [data-range]").nth(2).click();
  await take(p, "i-fitness-range-3");
  await tab(p, "strength");
  await p.locator("#view .chip[data-lift]").nth(1).click();
  await take(p, "i-strength-second-lift");
  // Schedule: goals, add a session, move, remove
  await tab(p, "schedule");
  for (const g of ["maintain", "recover", "improve"]) {
    await p.locator(`[data-sch="goal"][data-goal="${g}"]`).click();
    await take(p, `i-schedule-goal-${g}`);
  }
  await p.locator('[data-sch="add"]').nth(5).click();
  await take(p, "i-schedule-add-sheet");
  await p.locator('#sheet .add-kind[data-kind="bike"]').click();
  await take(p, "i-schedule-add-bike-length");
  await p.locator('#sheet [data-min="45"]').click();
  await take(p, "i-schedule-bike-added");
  await p.locator('[data-sch="add"]').nth(3).click();
  await p.locator('#sheet .add-kind[data-kind="swim"]').click();
  await take(p, "i-schedule-swim-added");
  await p.locator('[data-sch="more"]').nth(2).click();
  await take(p, "i-schedule-session-menu");
  await p.locator('.sess-actions:not([hidden]) :is([data-sch="remove"], [data-sch="skip"])').first().click(); // Remove (standard session) or Skip (plan extra)
  await take(p, "i-schedule-first-menu-action");
  const nMore = await p.locator('[data-sch="more"]').count();
  for (let i = 0; i < nMore; i++) { // first session that offers "Move"
    await p.locator('[data-sch="more"]').nth(i).click();
    const move = p.locator('.sess-actions:not([hidden]) [data-sch="move"]').first();
    if (await move.count()) { await move.click(); await take(p, "i-schedule-move-sheet"); await p.click("#sheet-close"); break; }
  }
  await p.locator("#view details > summary", { hasText: "Last 7 days" }).first().click();
  await take(p, "i-schedule-last-7-days");
  await p.locator("#view details > summary", { hasText: "How the plan is made" }).first().click();
  await take(p, "i-schedule-how-plan-is-made", wantPng(scheme, width));
  await p.locator('[data-sch="reset"]').click();
  await take(p, "i-schedule-reset");
  await ctx.close();
  return { shots, problems };
}

/* ---------- main ---------- */
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f) : null);
const rel = (f) => path.relative(REPO, f);
const png = (name) => `${name}.png`, dom = (name) => `${name}.html`;

function firstDiff(a, b) {
  const x = a.split("\n"), y = b.split("\n");
  for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i])
    return `line ${i + 1}\n      baseline: ${(x[i] ?? "<missing>").slice(0, 220)}\n      now:      ${(y[i] ?? "<missing>").slice(0, 220)}`;
  return "identical";
}

(async () => {
  const t0 = Date.now();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "garmin-ui-"));
  const siteCopy = path.join(tmp, "site");
  execFileSync(process.env.PYTHON || "python3", [path.join(HERE, "make_fixture.py"), ...(SITE_SRC.includes("app") ? ["--with-summary"] : []), "--site-copy", siteCopy, "--site-src", SITE_SRC], { stdio: ["ignore", "pipe", "inherit"] });
  const server = await serve(siteCopy);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  let shots = [], problems = [];
  try {
    const results = await Promise.all(SCHEMES.flatMap((s) => WIDTHS.map((w) => runCombo(browser, base, s, w))));
    results.forEach((r) => { shots.push(...r.shots); problems.push(...r.problems); });
  } finally { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  shots.sort((a, b) => a.name.localeCompare(b.name));
  if (ONLY) shots = shots.filter((s) => s.name.includes(ONLY));
  const uniqueProblems = [...new Set(problems)];

  if (RECORD) {
    await browser.close();
    if (uniqueProblems.length) { console.error("Refusing to record: the app produced console errors/warnings or failed requests:\n  " + uniqueProblems.join("\n  ")); process.exit(1); }
    fs.rmSync(BASELINE, { recursive: true, force: true });
    let pngBytes = 0, domBytes = 0, pngs = 0;
    for (const s of shots) {
      const d = path.join(BASELINE, "dom", dom(s.name)); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, s.dom); domBytes += Buffer.byteLength(s.dom);
      if (s.png) { const f = path.join(BASELINE, "png", png(s.name)); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s.png); pngBytes += s.png.length; pngs++; }
    }
    console.log(`Recorded ${shots.length} DOM snapshots (${(domBytes / 1e6).toFixed(2)} MB) and ${pngs} PNGs (${(pngBytes / 1e6).toFixed(2)} MB) in ${rel(BASELINE)} - ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    return;
  }

  // --check
  const cmpPage = await browser.newPage();
  const similar = (a, b) => cmpPage.evaluate(async ([x, y, tol]) => { // decode both PNGs in the browser and compare pixel by pixel
    const load = (b64) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = "data:image/png;base64," + b64; });
    const [ia, ib] = await Promise.all([load(x), load(y)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return { ok: false, why: `size ${ia.width}x${ia.height} vs ${ib.width}x${ib.height}` };
    const px = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const da = px(ia), db = px(ib);
    let n = 0, max = 0, first = null;
    for (let i = 0; i < da.length; i += 4) {
      const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]), Math.abs(da[i + 3] - db[i + 3]));
      if (d > max) max = d;
      if (d > tol) { n++; first ??= [(i / 4) % ia.width, Math.floor(i / 4 / ia.width)]; }
    }
    return { ok: n === 0, why: `${n} pixels differ by more than ${tol}/255 (largest difference ${max}), first at x=${first?.[0]} y=${first?.[1]}` };
  }, [a.toString("base64"), b.toString("base64"), PIXEL_TOLERANCE]);
  fs.rmSync(OUT, { recursive: true, force: true });
  let fail = 0, pass = 0;
  const report = (ok, label, hint) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : "\n      " + hint}`); };
  const seen = new Set();
  for (const s of shots) {
    seen.add(dom(s.name));
    const want = read(path.join(BASELINE, "dom", dom(s.name)));
    const keep = (kind, buf) => { const f = path.join(OUT, kind, kind === "dom" ? dom(s.name) : png(s.name)); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); return f; };
    if (!want) { report(false, `${s.name} (DOM)`, "no baseline for this snapshot (new snapshot? run --record deliberately)"); keep("dom", s.dom); }
    else if (want.toString() === s.dom) report(true, `${s.name} (DOM)`);
    else { const f = keep("dom", s.dom); report(false, `${s.name} (DOM)`, `first difference at ${firstDiff(want.toString(), s.dom)}\n      new render: ${f}`); }
    if (s.png) {
      const wantPng = read(path.join(BASELINE, "png", png(s.name)));
      if (!wantPng) { report(false, `${s.name} (PNG)`, "no baseline PNG"); keep("png", s.png); }
      else if (wantPng.equals(s.png)) report(true, `${s.name} (PNG)`);
      else {
        // Not byte-equal: the fixed tab bar's translucent blur is rasterised with +-4/255 noise now and then. Real changes are larger.
        const r = await similar(wantPng, s.png);
        if (r.ok) report(true, `${s.name} (PNG, within pixel tolerance)`);
        else { const f = keep("png", s.png); report(false, `${s.name} (PNG)`, `screenshot differs: ${r.why}\n      new render: ${f}`); }
      }
    }
  }
  if (!ONLY) {
    const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".html")) : []);
    for (const f of walk(path.join(BASELINE, "dom"))) if (!seen.has(f.split(path.sep).join("/"))) report(false, `${f} (DOM)`, "baseline exists but the snapshot was not produced");
  }
  await browser.close();
  uniqueProblems.forEach((m) => report(false, "console/network", m));
  if (!uniqueProblems.length) report(true, "console: no errors, warnings, failed or outside requests");
  console.log(`\n${fail ? "FAILED" : "PASSED"}: ${pass} ok, ${fail} failed, ${shots.length} snapshots - ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
