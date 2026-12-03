// Checks on the finished build (dist/): no inline code, a sensible service worker, the size budget. Run by `npm run check`.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
const BUDGET_JS_GZIP = 120 * 1024; // all JavaScript in dist/assets, gzip, fonts excluded
const fail = [];
const must = (ok, msg) => { if (!ok) fail.push(msg); };
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

const html = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
must(!/<script(?![^>]*\bsrc=)/.test(html), "index.html has an inline <script> (blocked by the CSP)");
must(!/<style|\sstyle=/.test(html), "index.html has inline style");
const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)?.[1] || "";
must(csp && !/unsafe-inline|unsafe-eval/.test(csp), "CSP missing or relaxed in the built index.html");

const files = walk(DIST).map((f) => path.relative(DIST, f).split(path.sep).join("/"));
const sw = fs.readFileSync(path.join(DIST, "sw.js"), "utf8");
const list = JSON.parse(sw.match(/const PRECACHE = (\[.*\]);/)[1]);
for (const f of files) if (!["sw.js", "fonts/OFL.txt"].includes(f)) must(list.includes(f), `${f} is not in the service worker's precache list`);
for (const f of list) if (f !== "./") must(files.includes(f), `precache lists ${f} but it was not built`);
must(files.some((f) => /^assets\/barlow-condensed-600-.*\.woff2$/.test(f)) && files.some((f) => /^assets\/barlow-condensed-700-.*\.woff2$/.test(f)), "Barlow Condensed fonts missing from the build");
must(files.filter((f) => /^assets\/instrument-sans-.*\.woff2$/.test(f)).length === 2, "Instrument Sans fonts missing from the build");
must(!files.includes("data.enc"), "data.enc must not be part of the build (the workflow adds it)");

const js = files.filter((f) => f.endsWith(".js") && f.startsWith("assets/"));
const total = js.reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(path.join(DIST, f))).length, 0);
const css = files.filter((f) => f.endsWith(".css")).reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(path.join(DIST, f))).length, 0);
console.log(`JavaScript ${(total / 1024).toFixed(1)} kB gzip (budget ${BUDGET_JS_GZIP / 1024} kB, ${js.length} files), CSS ${(css / 1024).toFixed(1)} kB gzip`);
must(total <= BUDGET_JS_GZIP, `JavaScript is ${(total / 1024).toFixed(1)} kB gzip, over the ${BUDGET_JS_GZIP / 1024} kB budget`);

if (fail.length) { console.error(fail.map((m) => `FAIL ${m}`).join("\n")); process.exit(1); }
console.log("build checks passed");
