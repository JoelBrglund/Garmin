// Tests for site/js/branch.js: reading data.enc from the data branch (ETag / 304 / fallback) and the poll loop.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createBranchReader, pollUntil, POLL_MS } from "../../site/js/branch.js";

const R = { repo: "o/r", token: "tok" };
const reply = (status, body, etag) => ({ status, headers: { get: (h) => (h.toLowerCase() === "etag" ? etag ?? null : null) }, json: async () => { if (body === undefined) throw new Error("no json"); return body; } });
function fakeFetch(...answers) {
  const calls = [];
  const fn = async (url, opts) => { calls.push({ url, opts }); const a = answers.shift(); if (a instanceof Error) throw a; return a; };
  fn.calls = calls;
  return fn;
}

describe("createBranchReader", () => {
  test("asks the contents API for the data branch with the raw media type, the token and no caching", async () => {
    const f = fakeFetch(reply(200, { ct: "x" }, '"a"'));
    await createBranchReader(R, f).poll();
    assert.equal(f.calls[0].url, "https://api.github.com/repos/o/r/contents/data.enc?ref=data");
    assert.equal(f.calls[0].opts.cache, "no-store");
    assert.equal(f.calls[0].opts.headers.Accept, "application/vnd.github.raw+json");
    assert.equal(f.calls[0].opts.headers.Authorization, "Bearer tok");
    assert.equal("If-None-Match" in f.calls[0].opts.headers, false);
  });
  test("200 returns the blob and its ETag; the ETag is sent back only after remember()", async () => {
    const f = fakeFetch(reply(200, { ct: "x" }, '"a"'), reply(200, { ct: "x" }, '"a"'), reply(304));
    const rd = createBranchReader(R, f);
    const first = await rd.poll();
    assert.deepEqual([first.state, first.blob, first.etag], ["new", { ct: "x" }, '"a"']);
    await rd.poll(); // not remembered (e.g. decrypt failed): still a full request
    assert.equal("If-None-Match" in f.calls[1].opts.headers, false);
    rd.remember('"a"');
    assert.equal((await rd.poll()).state, "unchanged");
    assert.equal(f.calls[2].opts.headers["If-None-Match"], '"a"');
  });
  test("a 304 never produces a blob (so nothing is decrypted)", async () => {
    const rd = createBranchReader(R, fakeFetch(reply(304)));
    rd.remember('"a"');
    assert.deepEqual(await rd.poll(), { state: "unchanged" });
  });
  test("a new ETag after a change returns the new blob", async () => {
    const f = fakeFetch(reply(200, { n: 2 }, '"b"'));
    const rd = createBranchReader(R, f); rd.remember('"a"');
    const res = await rd.poll();
    assert.equal(res.state, "new"); assert.equal(res.etag, '"b"');
    assert.equal(f.calls[0].opts.headers["If-None-Match"], '"a"');
  });
  test("404, 401, 403, 500, a network error and bad JSON all mean 'missing' (use the website copy)", async () => {
    for (const a of [reply(404), reply(401), reply(403), reply(500), new Error("offline"), reply(200, undefined, '"a"'), reply(304)]) {
      assert.deepEqual(await createBranchReader(R, fakeFetch(a)).poll(), { state: "missing" });
    }
  });
});

describe("pollUntil", () => {
  function clock() {
    let t = 0;
    return { now: () => t, sleep: async (ms) => { t += ms; } };
  }
  test("polls every 3 s and stops as soon as check() is true", async () => {
    const c = clock(), seen = []; let n = 0;
    const ok = await pollUntil({ ...c, timeout: 60000, check: async () => { seen.push(c.now()); return ++n === 4; } });
    assert.equal(ok, true);
    assert.deepEqual(seen, [3000, 6000, 9000, 12000]);
    assert.equal(POLL_MS, 3000);
  });
  test("runs periodic() after every 5th unsuccessful poll and lets its error escape", async () => {
    const c = clock(), runs = [];
    await assert.rejects(pollUntil({ ...c, timeout: 60000, check: async () => false, periodic: async (n) => { runs.push(n); if (n === 10) throw new Error("failed"); } }), /failed/);
    assert.deepEqual(runs, [5, 10]);
  });
  test("gives up after the timeout", async () => {
    const c = clock(); let n = 0;
    assert.equal(await pollUntil({ ...c, timeout: 9000, check: async () => { n++; return false; } }), false);
    assert.equal(n, 3);
  });
  test("tick() reports the elapsed time before each wait", async () => {
    const c = clock(), ticks = [];
    await pollUntil({ ...c, timeout: 6000, check: async () => false, tick: (ms) => ticks.push(ms) });
    assert.deepEqual(ticks, [0, 3000]);
  });
});
