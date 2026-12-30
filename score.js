// Adds up the holes played so far. Scores are { hole number: strokes }.
export function total(card, scores) {
  const played = card.filter(h => scores[h.hole]);
  const add = f => played.reduce((sum, h) => sum + f(h), 0);
  const strokes = add(h => scores[h.hole]), par = add(h => h.par);
  return { holes: played.length, strokes, toPar: strokes - par };
}
// The holes you're playing: "front" or "back" for nine, otherwise all 18.
export const part = (list, nine) => nine === "front" ? list.slice(0, 9) : nine === "back" ? list.slice(9) : list;
// Gives back the nine you picked, or null if there's none or someone has a score on the other holes, as that would hide it.
export const fitNine = (nine, all) => nine && all.every(scores => Object.keys(scores).every(n => n > 9 === (nine === "back"))) ? nine : null;
export const toParText = n => n === 0 ? "Level" : n > 0 ? "+" + n : "−" + -n;

// Handicaps, following the World Handicap System's Rules of Handicapping (rule numbers below). A guide, not an official one:
// it leaves out the daily playing conditions, which only the official system knows.
const tenth = n => Math.round(n * 10 + 1e-6) / 10; // the bit extra stops 21.85 being stored as 21.8499 and going down
// Shots you get for the round (6.1a). Below 0 means you give shots back. A course has ratings and cards for each colour of tee.
export const courseHandicap = (index, { ratings, cards }, tees) =>
  Math.round(index * ratings[tees][1] / 113 + ratings[tees][0] - cards[tees].reduce((sum, h) => sum + h.par, 0) + 1e-6);
// Shots you get on one hole. Stroke index 1 gets the first; when giving back, 18 goes first.
export const shotsOn = (h, shots) => Math.floor(shots / 18) + (h.si <= (shots % 18 + 18) % 18 ? 1 : 0);
// Stableford: 2 points for par after your shots.
export const points = (card, scores, shots) => card.reduce((sum, h) =>
  sum + (scores[h.hole] ? Math.max(0, h.par + 2 + shotsOn(h, shots) - scores[h.hole]) : 0), 0);

// The most a hole can count for, and what you put down if you pick up: par + 5 until you have a handicap, then two over par after your shots (3.1).
export const mostOn = (h, shots) => h.par + (shots === null ? 5 : Math.min(5, 2 + shotsOn(h, shots)));

// Cuts hole details down to what the score allows, if it was lowered after. The first shot is always the tee shot.
export function fitDetails(s, strokes) {
  let left = strokes - 1;
  const fit = { ...s };
  for (const k of ["putts", "pens", "sand", "chips"]) if (fit[k] != null) { fit[k] = Math.min(fit[k], left); left -= fit[k]; }
  return fit;
}

// What the hole details and scores you've put in add up to. holes is hardest first for each course: [{ hole, average }, …]
export function roundStats(rounds, courses) {
  let full = 0, over = 0, best = null, putts = 0, puttHoles = 0, hit = 0, fairways = 0;
  const missed = { L: 0, R: 0, S: 0 }, more = { gir: 0, greens: 0, tracked: 0, sand: 0, chips: 0, pens: 0 };
  const holes = {};
  for (const r of rounds) {
    const card = courses[r.course].cards[r.tees], t = total(card, r.scores);
    if (t.holes === 18) { full++; over += t.toPar; if (!best || t.toPar < best.toPar) best = { round: r, ...t }; }
    for (const h of card) {
      if (!r.scores[h.hole]) continue;
      const seen = (holes[r.course] ??= {})[h.hole] ??= { hole: h.hole, times: 0, over: 0 }, s = r.stats?.[h.hole] ?? {};
      seen.times++; seen.over += r.scores[h.hole] - h.par;
      if (s.putts != null) { putts += s.putts; puttHoles++; }
      if (s.fairway != null) { fairways++; hit += s.fairway; }
      if (s.miss) missed[s.miss]++;
      if (s.gir != null) { more.greens++; more.gir += s.gir; }
      if (s.gir != null || s.sand || s.chips || s.pens) { more.tracked++; for (const k of ["sand", "chips", "pens"]) more[k] += s[k] ?? 0; }
    }
  }
  return { full, average: full ? over / full : null, best, putts, puttHoles, hit, fairways, left: missed.L, right: missed.R, short: missed.S, ...more,
    holes: Object.fromEntries(Object.entries(holes).map(([id, all]) =>
      [id, Object.values(all).map(h => ({ hole: h.hole, average: h.over / h.times })).sort((a, b) => b.average - a.average)])) };
}

const USED = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 6, 6, 7, 8]; // how many of your best count, by how many you have (5.2a)
const EXTRA = { 3: -2, 4: -1, 6: -1 };
// Goes through your rounds in order. Gives your handicap now, how many rounds counted, and what it was before each round.
// last is your last 20 full rounds, oldest first: the handicap you played to in each (diff), whether it counts now, and your handicap after it.
// shortcut: only full 18-hole rounds count, add 9-hole ones if the club publishes ratings for each nine
export function handicaps(rounds, courses) {
  let index = null, best = [], last = [], counted = 0, lastDate;
  const before = new Map(), history = [];
  for (const r of [...rounds].sort((a, b) => a.date - b.date)) {
    before.set(r, index);
    const course = courses[r.course], card = course.cards[r.tees], [rating, slope] = course.ratings[r.tees];
    if (!card.every(h => r.scores[h.hole])) continue;
    const shots = index === null ? null : courseHandicap(index, course, r.tees);
    const gross = card.reduce((sum, h) => sum + Math.min(r.scores[h.hole], mostOn(h, shots)), 0);
    const diff = tenth((gross - rating) * 113 / slope);
    best = [...best, diff].slice(-20);
    const better = index === null ? 0 : tenth(index - diff);
    if (better >= 7) best = best.map(d => d - (better >= 10 ? 2 : 1)); // a very good round (5.9)
    counted++;
    if (best.length >= 3) {
      const n = USED[best.length];
      let next = [...best].sort((a, b) => a - b).slice(0, n).reduce((a, b) => a + b) / n + (EXTRA[best.length] ?? 0);
      if (counted > 20) { // it can't go up too fast from your lowest in the last year (5.7, 5.8)
        const low = Math.min(...history.filter(h => h.date >= lastDate - 365 * 864e5).map(h => h.index));
        if (next > low + 3) next = Math.min(low + 5, low + 3 + (next - low - 3) / 2);
      }
      index = Math.min(54, tenth(next));
      history.push({ date: r.date, index });
    }
    last = [...last, { round: r, index }].slice(-20);
    lastDate = r.date;
  }
  const counts = new Set(best.length < 3 ? [] : best.map((d, i) => i).sort((a, b) => best[a] - best[b]).slice(0, USED[best.length]));
  return { index, counted, before, last: last.map((l, i) => ({ ...l, diff: best[i], counts: counts.has(i) })) };
}

// How a score is marked on the card: circles under par, squares over, two for two or more. Par has none.
export const scoreMark = (strokes, par) => strokes === par ? "" : (strokes < par ? "circle" : "square") + (Math.abs(strokes - par) > 1 ? " two" : "");
// What a score is called on a hole, or "" past a triple bogey.
export const scoreName = (strokes, par) => strokes === 1 ? "Hole in one"
  : { "-3": "Albatross", "-2": "Eagle", "-1": "Birdie", 0: "Par", 1: "Bogey", 2: "Double", 3: "Triple" }[strokes - par] ?? "";
