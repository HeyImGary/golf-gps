// Run: node test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { greenYards, middleOf, nearestHole, bearing, halfway, heightAt, playsLike, suggestClub, yards } from "./geo.js";
const near = (a, b, tol) => assert.ok(Math.abs(a - b) < tol, `${a} is not close to ${b}`);
import { total, toParText } from "./score.js";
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
for (const h of holes) {
  const mid = h.line[0].map((v, i) => (v + h.line[1][i]) / 2);
  assert.equal(nearestHole(mid, holes).n, { 17: 2, 18: 3 }[h.n] ?? h.n);
  assert.equal(card[h.n - 1].hole, h.n);
  for (const p of [...h.line, ...(h.green ?? [])]) assert.ok(heightAt(p, heights) > 200, `no height on hole ${h.n}`);
  if (!h.green) continue;
  const d = greenYards(h.line[0], h.green);
  assert.ok(d.front < d.middle && d.middle < d.back && d.back - d.front < 70, `hole ${h.n}`);
}
// The icons on the photo are nothing without their styles.
const page = readFileSync(new URL("./index.html", import.meta.url), "utf8"), css = page.slice(0, page.indexOf("</style>"));
for (const name of ["dot", "me", "tee", "flag", "target", "dist"]) assert.match(css, new RegExp(`\\.${name}\\b[^{]*{`), name);
console.log("All good");
