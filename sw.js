// Saves the app on the phone. Shows the saved copy at once, then updates it for next time.
const FILES = ["./", "log.js", "geo.js", "score.js", "online.js", "courses.js", "weather.js", "supabase.js", "course.json", "scorecard.json", "heights.json",
  "outlane-course.json", "outlane-scorecard.json", "outlane-heights.json",
  "willow-valley-course.json", "willow-valley-scorecard.json", "willow-valley-heights.json", "baildon-course.json", "baildon-scorecard.json", "baildon-heights.json",
  "bradford-moor-course.json", "bradford-moor-scorecard.json", "bradford-moor-heights.json", "logo.svg", "favicon.png", "app-icon.png", "manifest.json", "app-icon-192.png", "app-icon-512.png", "west-end.jpg", "outlane.jpg", "willow-valley.jpg", "baildon.jpg", "photo-key.txt"];
// All or nothing: a mix of old and new files doesn't run. GitHub dates every file in a release the same, but for a while after one it can
// still hand out some old files. Then the saved copy stays, and it tries again next time. A local copy's files all have their own dates.
const local = ["127.0.0.1", "localhost"].includes(self.location.hostname);
async function update() {
  const got = await Promise.all(FILES.map(f => fetch(f, { cache: "no-cache" })));
  const header = (r, name) => r.headers.get(name) ?? "", dates = got.map(r => Date.parse(header(r, "last-modified")));
  if (!got.every(r => r.ok) || !local && Math.max(...dates) - Math.min(...dates) > 20e3) throw Error("Not one whole release");
  // The new set goes in its own store. The oldest store is the one used, so nothing changes until the old one goes, all at once.
  const old = (await caches.keys()).filter(k => k.startsWith("golf")), name = "golf-" + crypto.randomUUID(), c = await caches.open(name);
  // GitHub lets browsers reuse a file for 10 minutes without asking, so opening the app twice in that time gave the new page old files. no-cache makes them ask here.
  const keep = r => new Response(r.body, { headers: { "content-type": header(r, "content-type"), "last-modified": header(r, "last-modified"), "cache-control": "no-cache" } });
  try { await Promise.all(got.map((r, i) => c.put(FILES[i], keep(r)))); } catch (e) { await caches.delete(name); throw e; } // signal lost half way
  for (const k of old.reverse()) await caches.delete(k);
}
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(update()); });
self.addEventListener("message", e => e.waitUntil(update().then(() => e.ports[0].postMessage(true), () => e.ports[0].postMessage(false)))); // the app asks when its files don't fit together
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  if (e.request.mode === "navigate") e.waitUntil(update().catch(() => {})); // no signal: keep the saved copy
  const page = e.request.url.split("?")[0]; // signing in adds a one-time code to the address
  e.respondWith(caches.match(page).then(hit => hit || fetch(e.request)));
});
