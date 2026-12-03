// Service worker (generated into dist/sw.js by build/sw-plugin.js; the two __PLACEHOLDERS__ are filled in at build time).
// - The whole app shell is precached at install, so the installed app opens offline.
// - HTML, the manifest and data.enc are NETWORK FIRST (always fresh when online, last copy when offline).
// - Everything else is CACHE FIRST: the JS/CSS/font files have a content hash in their name and the cache name below is a
//   hash of every precached file, so each code release gets a new cache and old ones are deleted. Data-only runs
//   (every 3 hours) do not change the app files, so they keep the same cache name and installed apps do not reload.
// - A new version installs next to the old one, takes over at once (skipWaiting + claim) and the page reloads itself
//   when idle (services/updates.js).
const CACHE = "__CACHE__";
const PRECACHE = __PRECACHE__;
const scoped = (p) => new URL(p, self.registration.scope).href;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(PRECACHE.map((p) => new Request(scoped(p), { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const networkFirst = (req, key) =>
  // "no-cache" = ask the server whether the file changed (a cheap 304), so a new version never waits out the host's 10-minute cache.
  fetch(req, { cache: "no-cache" })
    .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); } return res; })
    .catch(() => caches.match(key).then((hit) => hit || Promise.reject(new Error("offline"))));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const path = url.pathname;
  if (path.endsWith("data.enc")) return void e.respondWith(networkFirst(e.request, scoped("data.enc"))); // ignore the cache-busting query string
  if (e.request.mode === "navigate") return void e.respondWith(networkFirst(e.request, scoped("./")).catch(() => caches.match(scoped("index.html"))));
  if (path.endsWith(".html") || path.endsWith(".webmanifest")) return void e.respondWith(networkFirst(e.request, e.request));
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  })));
});
