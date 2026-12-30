// Run: node test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { greenYards, middleOf, nearestHole, bearing, halfway, heightAt, playsLike, suggestClub, yards, steady } from "./geo.js";
const near = (a, b, tol) => assert.ok(Math.abs(a - b) < tol, `${a} is not close to ${b}`);
import { mostOn, scoreMark, scoreName, total, toParText, courseHandicap, shotsOn, points, handicaps, roundStats, fitDetails, part, fitNine } from "./score.js";
import { teeTimes, sky, roundWeather, windNow } from "./weather.js";
import { COURSES } from "./courses.js";
const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url)));

// A 20 yard square green, 100 yards north of the golfer.
const y = 1 / (111320 * 1.09361), lat = 53.73, x = y / Math.cos(lat * Math.PI / 180);
const sq = [[90, -10], [110, -10], [110, 10], [90, 10], [90, -10]].map(([n, e]) => [lat + n * y, e * x]);
const g = greenYards([lat, 0], sq);
near(g.front, 90, 0.1); near(g.middle, 100, 0.1); near(g.back, 110, 0.1);
assert.equal(g.onGreen, false);
assert.equal(greenYards([lat + 95 * y, 0], sq).onGreen, true);
near(yards([lat, 0], middleOf(sq)), 100, 0.1);
near(yards([53, -1.9], [54, -1.9]), 121740, 10);

// GPS that jumps 4 yards either side of you settles, keeps up with a walk, and never trails after a gap or a big move.
const walk = (from, speed, n, start = 0) => { let s = from; for (let i = 1; i <= n; i++) s = steady(s, { pt: [lat + (start + speed * i + (i % 2 ? 4 : -4)) * y, 0], acc: 5, speed, at: (s?.at ?? 0) + 1000 }); return s; };
const still = walk(null, 0, 30), off = p => (p[0] - lat) / y;
near(off(still.pt), 0, 1);
near(off(walk(still, 1.5, 30).pt), 45, 4);
near(off(steady(still, { pt: [lat + 9 * y, 0], acc: 5, speed: 0, at: still.at + 60e3 }).pt), 9, 0.01);
near(off(steady(still, { pt: [lat + 40 * y, 0], acc: 5, speed: 0, at: still.at + 1000 }).pt), 40, 0.01);

// Hitting north. Wind "from" is where it blows from, as in a weather forecast.
near(bearing([lat, 0], [lat + 1, 0]), 0, 0.01); near(bearing([lat, 0], [lat, 1]), 90, 0.01);
near(playsLike(150, 0, 0, { mph: 10, from: 0, temp: 15 }), 165, 0.01);
near(playsLike(150, 0, 0, { mph: 10, from: 180, temp: 15 }), 142.5, 0.01);
near(playsLike(150, 0, 0, { mph: 10, from: 270, temp: 15 }), 150, 0.01);
near(playsLike(150, 0, 0, { mph: 0, from: 0, temp: 5 }), 153, 0.01);

const bag = [["Driver", 220], ["7 iron", 150], ["8 iron", 140], ["Sand wedge", 80]];
assert.deepEqual([231, 230, 151, 145, 144, 70, 69].map(n => suggestClub(n, bag)),
  [null, "Driver", "7 iron", "7 iron", "8 iron", "Sand wedge", null]); // a tie goes to the longer club
assert.equal(suggestClub(100, []), null);

assert.equal(playsLike(150, 8, 0, null), 158);
const hill = { s: 0, n: 1, w: 0, e: 1, metres: [[10, 20], [30, 40]] };
near(heightAt([0.5, 0.5], hill), 25, 1e-9); near(heightAt([0.5, 0], hill), 20, 1e-9);
assert.ok(Number.isNaN(heightAt([2, 0.5], hill)));

// 100 yards north then 300 east: halfway is 100 yards along the second leg.
const half = halfway([[lat, 0], [lat + 100 * y, 0], [lat + 100 * y, 300 * x]]);
near(yards(half, [lat + 100 * y, 100 * x]), 0, 0.1);

const heights = read("./heights.json");
const { holes } = read("./course.json"), cards = read("./scorecard.json"), card = cards.White;
// Totals printed on the club's 2026 card: yards out, yards in, par.
const printed = { Blue: [2915, 3121, 69], White: [2885, 3077, 69], Yellow: [2810, 2901, 69], Red: [2645, 2690, 70] };
for (const [tee, c] of Object.entries(cards)) {
  const sum = (hs, k) => hs.reduce((a, h) => a + h[k], 0);
  assert.deepEqual([sum(c.slice(0, 9), "yards"), sum(c.slice(9), "yards"), sum(c, "par")], printed[tee], tee);
  assert.deepEqual(c.map(h => h.si).sort((a, b) => a - b), c.map(h => h.hole), tee); // each stroke index once
}
assert.deepEqual(total(card, {}), { holes: 0, strokes: 0, toPar: 0 });
assert.deepEqual(total(card, { 1: 4, 7: 4, 18: 6 }), { holes: 3, strokes: 14, toPar: 2 });
assert.deepEqual([0, 3, -2].map(toParText), ["Level", "+3", "−2"]);
// Hole 16's tees were placed by hand, so check them against the card.
const { line: l16, tees: t16 } = holes[15];
for (const [tee, start] of Object.entries({ White: l16[0], ...t16 }))
  near([start, ...l16.slice(1)].reduce((sum, p, i, l) => sum + (i ? yards(l[i - 1], p) : 0), 0), cards[tee][15].yards, 6);
for (const h of holes) {
  const mid = h.line[0].map((v, i) => (v + h.line[1][i]) / 2);
  assert.equal(nearestHole(mid, holes).n, { 17: 2, 18: 3 }[h.n] ?? h.n);
  assert.equal(card[h.n - 1].hole, h.n);
  for (const p of [...h.line, ...(h.green ?? [])]) assert.ok(heightAt(p, heights) > 200, `no height on hole ${h.n}`);
  if (!h.green) continue;
  const d = greenYards(h.line[0], h.green);
  assert.ok(d.front < d.middle && d.middle < d.back && d.back - d.front < 70, `hole ${h.n}`);
}
// Outlane, against the totals printed on the club's card.
const outlane = { ...COURSES.outlane, cards: read("./outlane-scorecard.json") }, out = read("./outlane-course.json").holes, hills = read("./outlane-heights.json");
const outPrinted = { White: [2962, 2910, 71], Yellow: [2792, 2690, 70], Red: [2587, 2503, 70] };
for (const [tee, c] of Object.entries(outlane.cards)) {
  const sum = (hs, k) => hs.reduce((a, h) => a + h[k], 0);
  assert.deepEqual([sum(c.slice(0, 9), "yards"), sum(c.slice(9), "yards"), sum(c, "par")], outPrinted[tee], tee);
  assert.deepEqual(c.map(h => h.si).sort((a, b) => a - b), c.map(h => h.hole), tee);
}
assert.deepEqual(out.map(h => h.n), outlane.cards.White.map(h => h.hole));
for (const h of out) {
  const d = greenYards(h.line[0], h.green), white = [h.tees?.White ?? h.line[0], ...h.line.slice(1)];
  assert.ok(d.front < d.middle && d.middle < d.back && d.back - d.front < 70, `Outlane hole ${h.n}`);
  for (const p of [...white, ...h.green]) assert.ok(heightAt(p, hills) > 170, `no height on Outlane hole ${h.n}`);
  if (h.n !== 13) near(white.reduce((sum, p, i) => sum + (i ? yards(white[i - 1], p) : 0), 0), outlane.cards.White[h.n - 1].yards, 16); // 13's white tee isn't on the map
}
// The courses added after: totals printed with each card (yards out, yards in, par), and every hole on the map, about as long as the card says.
const added = { "willow-valley": { Blue: [3192, 3665, 72], White: [3060, 3461, 72], Yellow: [2901, 3257, 72], Red: [2518, 2711, 72] },
  baildon: { Blue: [2915, 3316, 70], White: [2813, 3169, 70], Yellow: [2660, 3035, 70], Red: [2492, 2910, 72] },
  "bradford-moor": { White: [2908, 2908, 70], Yellow: [2718, 2718, 70], Red: [2473, 2473, 70] } };
for (const [id, totals] of Object.entries(added)) {
  const [{ holes }, cards, ground] = COURSES[id].files.map(f => read("./" + f)), sum = (hs, k) => hs.reduce((a, h) => a + h[k], 0);
  assert.deepEqual(Object.keys(cards), Object.keys(COURSES[id].ratings), id);
  for (const [tee, c] of Object.entries(cards)) {
    assert.deepEqual([sum(c.slice(0, 9), "yards"), sum(c.slice(9), "yards"), sum(c, "par")], totals[tee], id + tee);
    assert.deepEqual(c.map(h => h.si).sort((a, b) => a - b), c.map(h => h.hole), id + tee);
  }
  assert.deepEqual(holes.map(h => h.n), cards.White.map(h => h.hole));
  for (const h of holes) {
    const d = greenYards(h.line[0], h.green), white = [h.tees?.White ?? h.line[0], ...h.line.slice(1)];
    assert.ok(d.front < d.middle && d.middle < d.back && d.back - d.front < 70, `${id} hole ${h.n}`);
    for (const p of [...h.line, ...Object.values(h.tees ?? {}), ...h.green]) assert.ok(heightAt(p, ground) > 50, `no height on ${id} hole ${h.n}`);
    near(white.reduce((all, p, i) => all + (i ? yards(white[i - 1], p) : 0), 0), cards.White[h.n - 1].yards, 60);
  }
}
// The phone must save every course, or it won't open with no signal.
const worker = readFileSync(new URL("./sw.js", import.meta.url), "utf8");
for (const f of ["courses.js", ...Object.values(COURSES).flatMap(c => c.files)]) assert.ok(worker.includes(`"${f}"`), f);
// It only saves a new set if every file is from the same release.
const update = async (hostname, dateOf, ok = true) => {
  const stores = { golf: 1, "another-app": 1 };
  const run = new Function("self", "caches", "fetch", worker + "; return update;")({ location: { hostname }, addEventListener() {} },
    { keys: async () => Object.keys(stores), open: async k => { stores[k] = 0; return { put: async () => { stores[k]++; } }; }, delete: async k => delete stores[k] },
    async f => ({ ok, headers: { get: () => dateOf(f) } }));
  await run().catch(() => {});
  assert.equal(Object.keys(stores).length + stores["another-app"], 3); // always one whole set, and other apps on the same site are left alone
  return !stores.golf;
};
const may = "Fri, 01 May 2026 10:00:00 GMT", later = "Fri, 01 May 2026 10:09:00 GMT", mixed = f => f === "online.js" ? may : later;
assert.deepEqual([await update("x.github.io", () => may), await update("x.github.io", mixed), await update("127.0.0.1", mixed), await update("x.github.io", () => may, false)], [true, false, true, false]);

// Handicap. White: rating 69.1, slope 122, par 69. over(n) is a full round n over par, one extra shot a hole.
const all = { "west-end": { ...COURSES["west-end"], cards }, outlane };
const over = (n, day, tees = "White") => ({ date: day * 864e5, course: "west-end", tees,
  scores: Object.fromEntries(cards[tees].map((h, i) => [h.hole, h.par + Math.floor(n / 18) + (i < n % 18 ? 1 : 0)])) });
const index = list => handicaps(list.map((n, i) => over(n, i)), all).index;
const d = n => Math.round((69 + n - 69.1) * 1130 / 122) / 10; // worked out from the rule, for scores with no hole over the limit
assert.equal(index([18, 20]), null);
assert.equal(index([18, 20, 22]), Math.round((d(18) - 2) * 10) / 10); // 3 rounds: best one, less 2
assert.equal(index([18, 20, 22, 21]), Math.round((d(18) - 1) * 10) / 10);
assert.equal(index([18, 20, 22, 21, 19]), d(18));
near(index([18, 20, 22, 21, 19, 23]), (d(18) + d(19)) / 2 - 1, 0.051);
near(index([18, 20, 22, 21, 19, 23, 23]), (d(18) + d(19)) / 2, 0.051);
near(index(Array(20).fill(18)), d(18), 1e-9);
near(handicaps([10, ...Array(20).fill(18)].map((n, i) => over(n, i * 400)), all).index, d(18), 1e-9); // only the last 20 count
const partRound = over(18, 9); delete partRound.scores[18];
assert.equal(handicaps([over(18, 1), over(18, 2), partRound], all).counted, 2);
// The graph shows the last 20 full rounds and which count: the best 8 of 20, the best 1 of 3, and none before a handicap.
const shown = list => handicaps(list.map((n, i) => over(n, i)), all).last;
const twentyOne = shown([5, ...Array.from({ length: 20 }, (_, i) => 30 - i)]);
assert.deepEqual([twentyOne.length, twentyOne.findIndex(l => l.counts), twentyOne.filter(l => l.counts).length], [20, 12, 8]);
assert.deepEqual([shown([20, 18, 19]).map(l => l.counts), shown([20, 18]).map(l => l.counts)], [[false, true, false], [false, false]]);
assert.deepEqual([shown([20, 18, 19]).map(l => l.index === null), shown([20, 18])[1].diff], [[true, true, false], d(18)]);
const wild = over(18, 1); wild.scores[1] = 30; // par 3, so it counts as 8, which is 4 more than the 4 in over(18)
assert.equal(handicaps([wild, over(40, 2), over(40, 3)], all).index, Math.round((d(22) - 2) * 10) / 10);
// 7 or more better than your handicap takes 1 off every round, 10 or more takes 2
near(index([18, 18, 18, 18, 18, 10]), (d(18) + d(10)) / 2 - 1 - 1, 0.051);
near(index([18, 18, 18, 18, 18, 6]), (d(18) + d(6)) / 2 - 1 - 2, 0.051);
// Going up: half of anything over 3, and never more than 5 above your lowest in the last year, here d(9) - 2 after 3 rounds.
const slump = (n, gap = 1) => handicaps([...Array(20).fill(9), ...Array(n).fill(26)].map((n, i) => over(n, i * gap)), all).index, low = d(9) - 2;
near(slump(12), d(9), 1e-9);
near(slump(13), low + 3 + ((7 * d(9) + d(26)) / 8 - low - 3) / 2, 0.051);
near(slump(20), low + 5, 1e-9);
assert.ok(slump(20, 60) > low + 5); // that lowest is over a year old by now
assert.equal(index(Array(5).fill(90)), 54);
// The same scores at Outlane, 90 shots each: (90 - 69.2) x 113 / 124 = 19.0
const there = [1, 2, 3].map(day => ({ date: day * 864e5, course: "outlane", tees: "White", scores: Object.fromEntries(outlane.cards.White.map((h, i) => [h.hole, h.par + 1 + (i === 0)])) }));
assert.equal(handicaps(there, all).index, 17);
assert.equal(courseHandicap(17, outlane, "White"), 17);
assert.deepEqual([courseHandicap(18, all["west-end"], "White"), courseHandicap(18, all["west-end"], "Red"), courseHandicap(-2, all["west-end"], "White")], [20, 22, -2]);
assert.deepEqual([[1, 0], [1, 1], [2, 1], [18, 18], [2, 20], [3, 20], [18, -1], [17, -1]].map(([si, n]) => shotsOn({ si }, n)), [0, 1, 0, 1, 2, 1, -1, 0]);
assert.deepEqual([points(card, over(0, 1).scores, 0), points(card, over(18, 1).scores, 18), points(card, { 1: 9 }, 0)], [36, 36, 0]);

// Stats: two full rounds and a part one with putts and fairways
const some = { ...over(18, 3), scores: { 1: 6, 2: 4 }, stats: { 1: { putts: 3 }, 2: { putts: 1, fairway: true } } };
const st = roundStats([over(9, 1), { ...over(20, 2), stats: { 2: { fairway: false } } }, some], all);
assert.deepEqual([st.full, st.average, st.best.toPar, st.putts, st.puttHoles, st.hit, st.fairways], [2, 14.5, 9, 4, 2, 1, 2]);
const told = roundStats([{ ...over(9, 1), stats: { 1: { gir: true }, 2: { fairway: false, miss: "L", gir: false, sand: 1, chips: 2, pens: 1 }, 3: { putts: 2 } } }], all);
assert.deepEqual([told.left, told.right, told.gir, told.greens, told.tracked, told.sand, told.chips, told.pens], [1, 0, 1, 2, 2, 1, 2, 1]);
assert.deepEqual(fitDetails({ gir: false, putts: 3, sand: 1, chips: 2 }, 5), { gir: false, putts: 3, sand: 1, chips: 0 });
// The database turns away more than 2,000 characters a round, so every detail on all 18 holes must fit.
const fullest = Object.fromEntries(Array.from({ length: 18 }, (_, i) => [i + 1, { fairway: false, miss: "L", gir: false, putts: 10, sand: 5, chips: 5, pens: 5 }]));
assert.ok(JSON.stringify(fullest, null, 1).replace(/\n */g, " ").length < 2000);
assert.deepEqual([st.holes["west-end"][0], st.holes["west-end"].length], [{ hole: 1, average: 2 }, 18]); // 1, 2 and 3 over
assert.deepEqual([roundStats([], all).best, roundStats([], all).average], [null, null]);

// Picking up: no handicap, scratch, one shot on the hardest 10, two on the hardest 2, more than the rules allow, giving one back.
assert.deepEqual([null, 0, 10, 20, 72, -1].map(shots => mostOn({ par: 4, si: 2 }, shots)), [9, 6, 7, 8, 9, 6]);
assert.equal(mostOn({ par: 4, si: 18 }, -1), 5);
assert.equal(points([{ hole: 1, par: 4, si: 2 }], { 1: mostOn({ par: 4, si: 2 }, 20) }, 20), 0);
const names = par => Array.from({ length: 9 }, (_, i) => scoreName(i + 1, par)).join();
assert.equal(names(3), "Hole in one,Birdie,Par,Bogey,Double,Triple,,,");
assert.equal(names(5), "Hole in one,Albatross,Eagle,Birdie,Par,Bogey,Double,Triple,");

// Nine holes
assert.deepEqual(["front", "back", null].map(n => part(card, n).map(h => h.hole).join()), ["1,2,3,4,5,6,7,8,9", "10,11,12,13,14,15,16,17,18", card.map(h => h.hole).join()]);
assert.deepEqual([["front", [{}]], ["back", [{ 10: 4 }]], ["front", [{ 9: 4 }, { 10: 4 }]], ["back", [{ 9: 4 }]], ["", [{}]], [null, [{}]]].map(a => fitNine(...a)), ["front", "back", null, null, null, null]);

// The weather for a round: light from 8:24am to 3:50pm, rain from 1pm.
const at = (h, m = 0, d = 25) => new Date(2026, 11, d, h, m).getTime();
const forecast = { sun: [25, 26].map(d => ({ rise: at(8, 24, d), set: at(15, 50, d) })),
  hours: Array.from({ length: 48 }, (_, h) => ({ t: at(h), temp: 8, rain: h === 12 ? 30 : h >= 13 && h < 16 ? 80 : 5, gust: h, code: h === 14 ? 71 : 3 })) };
const times = now => teeTimes(forecast, now).hours.map(h => new Date(h.t).getHours() + (new Date(h.t).getDate() === 26 ? "+" : "")).join();
assert.equal(times(at(7)), "8,9,10,11,12,13,14,15");
assert.equal(times(at(12, 30)), "12,13,14,15"); // the hour you're in still counts
assert.equal(times(at(16)), "8+,9+,10+,11+,12+,13+,14+,15+"); // dark, so tomorrow
assert.equal(times(at(16, 0, 26)), ""); // too old to use
const plan = (h, now = at(7)) => roundWeather(forecast, forecast.sun[0], at(h), now);
assert.deepEqual([plan(8).wet, plan(8).maybe, plan(8).late, plan(8).rain], [undefined, undefined, false, 5]);
assert.deepEqual(plan(9).maybe, { rain: 30, hole: 14 });
assert.deepEqual([plan(10).wet.hole, plan(10).late, plan(10).gust], [14, false, 13]);
assert.deepEqual([plan(12).late, plan(12).darkHole, plan(12).wet.hole, plan(13).wet.hole], [true, 17, 5, 0]);
assert.equal(plan(10, at(10, 45)).end, at(14, 45)); // teeing off now, not at 10
const nines = (h, nine) => roundWeather(forecast, forecast.sun[0], at(h), at(7), nine);
assert.deepEqual([nines(12, "front").late, nines(12, "front").wet.hole, nines(12, "back").wet.hole, nines(10, "back").wet, nines(11, "back").maybe.hole], [false, 5, 14, undefined, 14]);
const windy = { got: at(9), hours: [9, 10, 16].map(h => ({ t: at(h), wind: h, from: 270, temp: 5 })) };
assert.deepEqual([windNow(windy, at(9, 20)).mph, windNow(windy, at(9, 40)).mph, windNow(windy, at(12)), windNow(windy, at(16))], [9, 10, null, null]); // no hour near, then too old
assert.equal(sky(forecast.hours[14]), "Snow");
const june = { sun: [{ rise: at(4, 40), set: at(21, 40) }], hours: forecast.hours };
assert.deepEqual([teeTimes(june, at(3)).hours.length, new Date(teeTimes(june, at(3)).hours[0].t).getHours()], [16, 6]);

// Saving online, against a pretend server. The full list of rounds is big, so it's only asked for when it has to be.
const store = {}, asked = [];
const row = (id, game_id, user_id, finished) => ({ id, game_id, user_id, finished, name: id, played_at: "2026-12-25", course: "outlane", tees: "White", scores: {}, entered: {}, handicap: null, stats: {}, games: { code: "ABC123" } });
let db = [row("old", "g0", "u1", true), row("oldBob", "g0", "u2", true)], fail = false, signedIn = "u1", invited;
const table = name => {
  let list = () => db, kind = "all";
  const q = { select: () => q, order: () => q, upsert: () => (kind = "", q), update: () => (kind = "", q), maybeSingle: () => (kind = "", list = () => null, q),
    eq: (k, v) => { if (kind) { kind = "game"; list = () => db.filter(r => r[k] === v); } return q; },
    then: (ok, no) => { if (name === "rounds" && kind) asked.push(kind); return Promise.resolve(fail ? { error: Error("no signal") } : { data: structuredClone(list()) }).then(ok, no); } };
  return q;
};
const channel = { on: () => channel, subscribe: () => channel };
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
globalThis.window = { supabase: { createClient: () => ({ from: table, channel: () => channel, removeChannel() {},
  auth: { getSession: async () => ({ data: { session: signedIn && { user: { id: signedIn } } } }), signOut: async () => {} },
  rpc: async (name, sent) => { if (name === "invite_friends") invited = sent; if (name === "my_friends") return { data: { code: "FRIENDLY", hide: false, list: [{ id: "u3", name: "Cat", state: "friend" }] } }; if (name === "start_game") db = [row("mine", "g1", "u1", false), row("bob", "g1", "u2", false), ...db]; return { data: null }; } }) } };
const heard = {}, posts = [];
Object.assign(globalThis, { addEventListener: (name, job) => { heard[name] = job; }, location: { hostname: "localhost" }, document: { lastModified: "12/29/2026 10:00:00" } });
let answer = 0; // 0 is no signal
globalThis.fetch = async (url, { body }) => { if (!answer) throw Error("no signal"); posts.push(...JSON.parse(body)); return { ok: answer < 300, status: answer }; };
const online = await import("./online.js");
for (const [, name] of readFileSync(new URL("./index.html", import.meta.url), "utf8").matchAll(/\bonline\.(?!js\b)(\w+)/g)) assert.ok(name in online, "online." + name); // or the app would think it's a mix
const said = () => asked.splice(0).join(), warn = console.warn;
console.warn = () => {};
fail = true; await online.sync(); fail = false; said();
await online.sync(); assert.equal(said(), "all"); // the first try had no signal, so it asks again
await online.sync(); assert.equal(said(), ""); // tapping about outside a round
await online.startGame("White", {}, "outlane"); assert.equal(said(), "all");
db.find(r => r.id === "bob").scores = { 1: 5 };
await online.sync(); assert.equal(said(), "game");
assert.deepEqual([online.live().cards.map(c => c.id + (c.scores[1] ?? "")), online.pastRounds().map(r => r.id + r.others.length)], [["mine", "bob5"], ["old1"]]); // Bob's score came, and past rounds stayed
assert.deepEqual([online.friends().code, online.playedWith()], ["FRIENDLY", [{ id: "u2", name: "bob" }]]); // Bob can be added, you can't
await online.inviteFriends(["u3"]); assert.deepEqual(invited, { game: "g1", people: ["u3"] }); // into the round you're in
db = db.filter(r => r.id !== "bob"); await online.sync(); assert.equal(online.live().cards.length, 1); // Bob left
db.find(r => r.id === "mine").finished = true; await online.sync(); assert.deepEqual([online.live(), online.pastRounds().length], [null, 2]); said();
online.keep({ date: 1, course: "outlane", tees: "White", scores: { 1: 4 } }); const [own] = online.waiting(); db.push({ ...row(own.id, null, "u1", true) });
await online.sync(); assert.deepEqual([said(), online.waiting().length], ["all", 0]); // a round sent from this phone has to be seen online
const now = Date.now; Date.now = () => now() + 301e3; await online.sync(); assert.equal(said(), "all"); Date.now = now;
await online.hideRound("mine", true); assert.equal(online.pastRounds().find(r => r.id === "mine").hidden, true); said();
await online.editRound("mine", { tees: "Yellow" }); assert.equal(online.pastRounds().find(r => r.id === "mine").tees, "Yellow");
fail = true; online.keep({ id: "here", date: 2, course: "outlane", tees: "White", scores: { 1: 4 } }); await online.editRound("here", { scores: { 1: 5 } }); // no signal, so it's changed on the phone
assert.deepEqual(online.waiting().map(r => r.scores), [{ 1: 5 }]); await assert.rejects(online.editRound("mine", { tees: "Red" })); fail = false; store.rounds = "[]"; said();
await online.signOut(); assert.equal(online.friends(), null); await online.sync(); assert.equal(said(), "all"); // signed back in
console.warn = warn;

// Problems wait on the phone with no signal, then go once each, marked dev or prod, with nothing private in them.
const { log, sendLogs } = await import("./log.js"), logs = () => JSON.parse(store.logs);
assert.deepEqual(logs().map(l => [l.env, l.kind, l.message]).map(l => l.join()), [`dev,sync,${logs()[0].message}`]); // the failed sync above
assert.match(logs()[0].message, /^Error \| no signal/);
const crash = Object.assign(Error('"bob@example.com" at https://x.uk/a?code=secret'), { stack: "at f (https://heyimgary.github.io/golf-gps/?code=a/b:512:9)\nat https://heyimgary.github.io/golf-gps/online.js:80:3" });
location.hostname = "heyimgary.github.io";
heard.error({ error: crash }); heard.error({ error: crash });
assert.deepEqual([logs().length, logs()[1].env, logs()[1].message], [2, "prod", 'Error | "[email]" at https://x.uk/a | index.html:512:9 < online.js:80:3']);
answer = 503; await sendLogs(); assert.equal(logs().length, 2); posts.length = 0;
answer = 201; await sendLogs(); assert.deepEqual([logs().length, posts.length], [0, 2]);
log("action", { message: "m".repeat(900), code: "42501" }); await sendLogs(); assert.equal(posts[2].message.length, 500);
log("start", undefined); assert.equal(store.phone, posts[0].phone);

assert.deepEqual([1, 2, 3, 4, 5, 6, 9].map(n => scoreMark(n, 4)), ["circle two", "circle two", "circle", "", "square", "square two", "square two"]);

// The icons on the photo are nothing without their styles.
const page = readFileSync(new URL("./index.html", import.meta.url), "utf8"), css = page.slice(0, page.indexOf("</style>"));
for (const name of ["dot", "me", "tee", "flag", "target", "dist"]) assert.match(css, new RegExp(`\\.${name}\\b[^{]*{`), name);
console.log("All good");
