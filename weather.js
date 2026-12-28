// What the forecast means for a round. Times are milliseconds. hours: [{ t, temp, rain (% chance), wind, from, gust, code }], sun: [{ rise, set }] for today and tomorrow.
const HOUR = 3600e3;
const ROUND = 4 * HOUR; // shortcut: everyone gets 4 hours for 18 holes, let people set their own if it's far out for them

// The hours you could tee off: the daylight left today, or tomorrow's once it's dark. No day before 6am.
export function teeTimes({ hours, sun }, now) {
  const day = sun.find(s => now < s.set);
  if (!day) return { day: null, hours: [] };
  const six = new Date(day.rise).setHours(6, 0, 0, 0);
  return { day, hours: hours.filter(h => h.t + HOUR > Math.max(now, day.rise, six) && h.t < day.set) };
}
const isWet = h => h.rain >= 50;
export const sky = h => isWet(h) ? (h.code >= 71 && h.code <= 77 || h.code === 85 || h.code === 86 ? "Snow" : "Rain") : h.code <= 2 ? "Sunny" : "Cloudy";

// The weather while you're out, if you tee off at start (or now, if that hour has already begun).
export function roundWeather({ hours }, day, start, now, nine) {
  const from = Math.max(start, now), round = nine ? ROUND / 2 : ROUND, end = from + round, out = hours.filter(h => h.t + HOUR > from && h.t < end);
  if (!out.length) return null;
  const holes = nine ? 9 : 18, hole = t => (nine === "back" ? 9 : 0) + Math.min(holes, Math.max(1, Math.round((t - from) / round * holes)));
  const wet = out.find(isWet), maybe = out.find(h => h.rain >= 25);
  return { out, end, late: end > day.set, darkHole: hole(day.set),
    wet: wet && { sky: sky(wet), t: wet.t, hole: wet.t <= from ? 0 : hole(wet.t) }, // hole 0: from the start
    maybe: maybe && !wet && { rain: maybe.rain, hole: maybe.t <= from ? 0 : hole(maybe.t) },
    rain: Math.max(...out.map(h => h.rain)), gust: Math.round(Math.max(...out.map(h => h.gust))) };
}

// The wind and temperature for the hour nearest now. A forecast over six hours old is too old to trust for yards.
export function windNow({ got, hours }, now) {
  const h = now - got < 6 * HOUR && hours.find(h => Math.abs(h.t - now) <= HOUR / 2);
  return h && h.wind != null ? { mph: h.wind, from: h.from, temp: h.temp } : null;
}
