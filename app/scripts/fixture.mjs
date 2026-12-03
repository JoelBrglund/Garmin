// Makes an encrypted copy of the synthetic fixture (tools/ui/make_fixture.py + fetch/encrypt.py) and returns the path of
// data.enc. Passphrase: "test passphrase 1234". Needs Python 3 with `cryptography` (PYTHON=... to choose the interpreter).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PASSPHRASE = "test passphrase 1234";
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, "../..");

export function makeFixtureEnc(outDir) {
  const py = process.env.PYTHON || "python3";
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "garmin-fixture-"));
  const site = path.join(scratch, "site");
  execFileSync(py, [path.join(REPO, "tools/ui/make_fixture.py"), "--with-summary", "--site-copy", site], { stdio: ["ignore", "ignore", "inherit"] });
  fs.mkdirSync(outDir, { recursive: true });
  const dest = path.join(outDir, "data.enc");
  fs.copyFileSync(path.join(site, "data.enc"), dest);
  fs.rmSync(scratch, { recursive: true, force: true });
  return dest;
}

/** The plain synthetic fixture (an object). */
export function makeFixtureJson() {
  const py = process.env.PYTHON || "python3";
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "garmin-fixture-"));
  const file = path.join(scratch, "data.json");
  execFileSync(py, [path.join(REPO, "tools/ui/make_fixture.py"), "--json", file], { stdio: ["ignore", "ignore", "inherit"] });
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.rmSync(scratch, { recursive: true, force: true });
  return data;
}

/** Same format as fetch/encrypt.py (gzip, AES-256-GCM, PBKDF2-SHA256). Few rounds by default so tests are fast. */
export async function encryptJson(obj, passphrase = PASSPHRASE, iter = 1000) {
  const { pbkdf2Sync, randomBytes, createCipheriv } = await import("node:crypto");
  const { gzipSync } = await import("node:zlib");
  const salt = randomBytes(16), iv = randomBytes(12);
  const key = pbkdf2Sync(passphrase, salt, iter, 32, "sha256");
  const c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(gzipSync(Buffer.from(JSON.stringify(obj)))), c.final(), c.getAuthTag()]);
  return { v: 1, kdf: "PBKDF2-SHA256", iter, salt: salt.toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64") };
}
