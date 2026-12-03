// Vite plugin: after the bundle is written, list every file in dist/ and write dist/sw.js from sw.template.js with a
// cache name derived from the content of those files (replaces scripts/stamp_sw.py for this app).
// data.enc is never part of dist/ (the workflow adds it afterwards), so data-only runs keep the same cache name.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join("/")];
  });
}

const SKIP = (f) => f === "sw.js" || f === "data.enc" || f.endsWith(".map") || f.endsWith("OFL.txt");

/** The precache list and hash for a built folder (exported for the tests). */
export function precacheFor(dist) {
  const files = walk(dist).filter((f) => !SKIP(f)).sort();
  const hash = createHash("sha256");
  for (const f of files) { hash.update(f); hash.update(fs.readFileSync(path.join(dist, f))); }
  return { files, hash: hash.digest("hex").slice(0, 10) };
}

export function renderSw(template, files, hash) {
  // "index.html" is listed once; "./" (the start URL) is answered from it, see the fetch handler.
  return template.replace("__CACHE__", `garmin-${hash}`).replace("__PRECACHE__", JSON.stringify(["./", ...files]));
}

export function serviceWorker() {
  let outDir = "dist";
  return {
    name: "garmin-service-worker",
    apply: "build",
    configResolved(cfg) { outDir = path.resolve(cfg.root, cfg.build.outDir); },
    closeBundle() {
      const { files, hash } = precacheFor(outDir);
      const template = fs.readFileSync(path.join(HERE, "sw.template.js"), "utf8");
      fs.writeFileSync(path.join(outDir, "sw.js"), renderSw(template, files, hash));
    },
  };
}
