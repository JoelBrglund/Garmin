/* ---------- Fast data path ----------
   Every update run also pushes the encrypted data.enc to a branch called "data" (one commit, no history).
   The refresh button reads that branch through the GitHub API, which shows new data seconds after the fetch
   finishes, instead of waiting for the GitHub Pages copy to be deployed and spread. The repository is public and
   data.enc is encrypted, so the branch exposes nothing the website does not already. All helpers take their
   dependencies as arguments so they can be tested without a network. */

export const POLL_MS = 3000;          // how often to look for new data while an update runs
export const RUN_CHECK_EVERY = 5;     // check the workflow run itself every 5th poll (15 s)

// Reader for data.enc on the data branch. An unchanged file answers 304 (cheap, not counted against the rate
// limit), so the file is only downloaded and decrypted when it really changed.
// poll() resolves to {state: "new", blob, etag} | {state: "unchanged"} | {state: "missing"}:
// "missing" covers a branch that does not exist yet and any API problem, and means "use the website copy instead".
export function createBranchReader(r, fetchFn = (...a) => fetch(...a)) {
  let etag = null;
  return {
    async poll() {
      const headers = { Accept: "application/vnd.github.raw+json", Authorization: `Bearer ${r.token}`, "X-GitHub-Api-Version": "2022-11-28" };
      if (etag) headers["If-None-Match"] = etag;
      let res;
      try { res = await fetchFn(`https://api.github.com/repos/${r.repo}/contents/data.enc?ref=data`, { cache: "no-store", headers }); }
      catch { return { state: "missing" }; }
      if (res.status === 304 && etag) return { state: "unchanged" };
      if (res.status !== 200) return { state: "missing" };
      let blob;
      try { blob = await res.json(); } catch { return { state: "missing" }; }
      return { state: "new", blob, etag: res.headers.get("ETag") };
    },
    // Call after the blob was decrypted and used, so a failed decrypt is retried instead of being skipped by a later 304.
    remember(tag) { etag = tag || null; },
  };
}

// Calls check() every `interval` ms until it returns true (-> true) or `timeout` ms have passed (-> false).
// tick(elapsedMs) runs before each wait; periodic(pollNumber) runs after every `every`-th unsuccessful check.
export async function pollUntil({ check, interval = POLL_MS, timeout, sleep, now = () => Date.now(), tick = () => {}, periodic = async () => {}, every = RUN_CHECK_EVERY }) {
  const started = now();
  let polls = 0;
  while (now() - started < timeout) {
    tick(now() - started);
    await sleep(interval);
    if (await check()) return true;
    if (++polls % every === 0) await periodic(polls);
  }
  return false;
}
