// Saves the app on the phone. Shows the saved copy at once, then updates it for next time.
const FILES = ["./", "geo.js", "score.js", "online.js", "courses.js", "weather.js", "supabase.js", "course.json", "scorecard.json", "heights.json",
  "outlane-course.json", "outlane-scorecard.json", "outlane-heights.json", "logo.svg", "favicon.png", "app-icon.png", "west-end.jpg", "outlane.jpg", "photo-key.txt"];
// All or nothing: a mix of old and new files doesn't run.
const update = () => caches.open("golf").then(c => c.addAll(FILES.map(f => new Request(f, { cache: "no-cache" }))));
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(update()); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  if (e.request.mode === "navigate") e.waitUntil(update().catch(() => {})); // no signal: keep the saved copy
  const page = e.request.url.split("?")[0]; // signing in adds a one-time code to the address
  e.respondWith(caches.open("golf").then(c => c.match(page)).then(hit => hit || fetch(e.request)));
});
