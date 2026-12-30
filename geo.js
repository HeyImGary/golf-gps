// Points are [lat, lon]. Flat x/y in yards is accurate enough across one golf course.
const K = 111320 * 1.09361;
export const toXY = ([lat, lon], o) => [(lon - o[1]) * K * Math.cos(o[0] * Math.PI / 180), (lat - o[0]) * K];
export const fromXY = ([x, y], o) => [o[0] + y / K, o[1] + x / (K * Math.cos(o[0] * Math.PI / 180))];
export const yards = (a, b) => Math.hypot(...toXY(b, a));

// Settles a jumpy GPS. Blends each new fix { pt, acc, speed, at } (yards, yards a second, ms) into the last answer: a little when you stand still, more as you move.
// Starts afresh after a gap, or when the fix is clearly somewhere else, so it can't trail behind you.
export function steady(last, { pt, acc, speed, at }) {
  const noise = Math.max(acc, 1) ** 2, gap = last && (at - last.at) / 1000;
  if (!last || gap > 10 || yards(last.pt, pt) > 2 * acc + 5) return { pt, at, unsure: noise };
  const unsure = last.unsure + Math.max(gap, 0) * ((2 * (speed ?? 0.5)) ** 2 + 0.25), trust = unsure / (unsure + noise);
  return { pt: last.pt.map((v, i) => v + (pt[i] - v) * trust), at, unsure: unsure * (1 - trust) };
}

function centroid(p) {
  let area = 0, x = 0, y = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const c = p[j][0] * p[i][1] - p[i][0] * p[j][1];
    area += c; x += (p[j][0] + p[i][0]) * c; y += (p[j][1] + p[i][1]) * c;
  }
  return [x / (3 * area), y / (3 * area)];
}

export const middleOf = green => fromXY(centroid(green.map(q => toXY(q, green[0]))), green[0]);

// Front and back are where the straight line from you through the middle crosses the green's edge.
export function greenYards(from, green) {
  const p = green.map(q => toXY(q, from));
  const [cx, cy] = centroid(p), middle = Math.hypot(cx, cy);
  const ux = cx / middle, uy = cy / middle, hits = [];
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const s1 = ux * p[j][1] - uy * p[j][0], s2 = ux * p[i][1] - uy * p[i][0];
    if ((s1 > 0) === (s2 > 0)) continue;
    const t = s1 / (s1 - s2);
    hits.push(ux * (p[j][0] + t * (p[i][0] - p[j][0])) + uy * (p[j][1] + t * (p[i][1] - p[j][1])));
  }
  const front = Math.min(...hits);
  return { front: Math.max(0, front), middle, back: Math.max(...hits), onGreen: front < 0 };
}

export function yardsToLine(pt, line) {
  const p = line.map(q => toXY(q, pt));
  let best = Infinity;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1], dx = p[i][0] - ax, dy = p[i][1] - ay;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

export const bearing = (a, b) => { const [x, y] = toXY(b, a); return Math.atan2(x, y) * 180 / Math.PI; };

// Ground height in metres, blended from the four nearest survey points. NaN if off the edge.
export function heightAt([lat, lon], { s, n, w, e, metres }) {
  const y = (lat - s) / (n - s) * (metres.length - 1), x = (lon - w) / (e - w) * (metres[0].length - 1);
  const r = Math.floor(y), c = Math.floor(x), fy = y - r, fx = x - c;
  const at = (i, j) => metres[i]?.[j] ?? NaN;
  return (at(r, c) * (1 - fx) + at(r, c + 1) * fx) * (1 - fy) + (at(r + 1, c) * (1 - fx) + at(r + 1, c + 1) * fx) * fy;
}

// Golfer's rules of thumb: 1 yard per yard of climb, plus 1% per mph into the wind, less 0.5% per mph behind,
// and 2% per 10°C away from a 15°C day. Without weather, only the slope counts.
export function playsLike(actual, rise, direction, weather) {
  if (!weather) return actual + rise;
  const into = weather.mph * Math.cos((weather.from - direction) * Math.PI / 180);
  return actual * (1 + into * (into > 0 ? 0.01 : 0.005) + (15 - weather.temp) * 0.002) + rise;
}

// The point halfway along a line, following its bends.
export function halfway(line) {
  const legs = line.slice(1).map((p, i) => yards(line[i], p));
  let left = legs.reduce((a, b) => a + b) / 2, i = 0;
  while (left > legs[i]) left -= legs[i++];
  return line[i].map((v, k) => v + (line[i + 1][k] - v) * left / legs[i]);
}

export const nearestHole = (pt, holes) =>
  holes.reduce((a, b) => yardsToLine(pt, b.line) < yardsToLine(pt, a.line) ? b : a);
// The club whose carry is nearest, from [[name, carry], …] longest first. None if it's well out of range of them all.
export function suggestClub(yards, clubs) {
  if (!clubs.length || yards > clubs[0][1] + 10 || yards < clubs.at(-1)[1] - 10) return null;
  return clubs.reduce((best, c) => Math.abs(c[1] - yards) < Math.abs(best[1] - yards) ? c : best)[0];
}
