// Service worker: lets the installed app open without internet by keeping the last copy.
// Always tries the network first, so you see fresh data whenever you're online.
// The cache name below is stamped automatically by scripts/stamp_sw.py (run by the workflow before publishing):
// it is a hash of the code files, so it changes with every code release and stays the same for data-only runs.
// No need to bump it by hand; the value committed here is just a working default.
const CACHE = "garmin-711ea62f61";
const SHELL = [
  "./", "index.html", "style.css", "app.js", "calendar-sync.js", "js/analysis.js", "js/charts.js",
  "js/config.js", "js/crypto.js", "js/hevy.js", "js/html.js", "js/icons.js", "js/lock.js", "js/main.js", "js/prepare.js",
  "js/branch.js", "js/refresh.js", "js/schedule-actions.js", "js/schedule.js", "js/state.js", "js/status.js", "js/ui.js",
  "js/updates.js", "js/util.js", "js/views/activities.js", "js/views/fitness.js", "js/views/render.js",
  "js/views/schedule.js", "js/views/sleep.js", "js/views/strength.js", "js/views/today.js", "js/today-copy.js", "js/fold.js", "js/spark.js",
  "manifest.webmanifest", "fonts/barlow-condensed-600.woff2", "fonts/barlow-condensed-700.woff2", "icons/icon-192.png", "icons/apple-touch-icon.png", "icons/favicon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    // "no-cache" = ask the server whether the file changed (a cheap 304 when it hasn't), so a new version never waits out the host's 10-minute cache.
    fetch(e.request, { cache: "no-cache" })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          // Store data.enc under one key, ignoring the cache-busting query string.
          caches.open(CACHE).then((c) => c.put(url.pathname.endsWith("data.enc") ? "data.enc" : e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(url.pathname.endsWith("data.enc") ? "data.enc" : e.request))
  );
});
