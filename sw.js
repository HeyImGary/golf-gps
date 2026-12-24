// Saves the app on the phone. Shows the saved copy at once, then updates it for next time.
const FILES = ["./", "geo.js", "score.js", "course.json", "scorecard.json", "heights.json", "photo-key.txt"];
self.addEventListener("install", e => e.waitUntil(caches.open("golf").then(c => c.addAll(FILES))));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  const fresh = caches.open("golf").then(async c => {
    const r = await fetch(e.request, { cache: "no-cache" });
    if (r.ok) await c.put(e.request, r.clone());
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.open("golf").then(c => c.match(e.request)).then(hit => hit || fresh));
});
