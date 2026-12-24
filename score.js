// Adds up the holes played so far. Scores are { hole number: strokes }.
export function total(card, scores) {
  const played = card.filter(h => scores[h.hole]);
  const add = f => played.reduce((sum, h) => sum + f(h), 0);
  const strokes = add(h => scores[h.hole]), par = add(h => h.par);
  return { holes: played.length, strokes, toPar: strokes - par };
}
export const toParText = n => n === 0 ? "Level" : n > 0 ? "+" + n : "−" + -n;

// Handicaps, following the World Handicap System's Rules of Handicapping (rule numbers below). A guide, not an official one:
// it leaves out the daily playing conditions, which only the official system knows.
// Course and slope ratings from the club's 2026 card: men's for Blue, White and Yellow, ladies' for Red.
const RATINGS = { Blue: [69.6, 124], White: [69.1, 122], Yellow: [68.1, 120], Red: [71.6, 126] };
const tenth = n => Math.round(n * 10 + 1e-6) / 10; // the bit extra stops 21.85 being stored as 21.8499 and going down
// Shots you get for the round (6.1a). Below 0 means you give shots back.
export const courseHandicap = (index, tees, card) =>
  Math.round(index * RATINGS[tees][1] / 113 + RATINGS[tees][0] - card.reduce((sum, h) => sum + h.par, 0) + 1e-6);
// Shots you get on one hole. Stroke index 1 gets the first; when giving back, 18 goes first.
export const shotsOn = (h, shots) => Math.floor(shots / 18) + (h.si <= (shots % 18 + 18) % 18 ? 1 : 0);
// Stableford: 2 points for par after your shots.
export const points = (card, scores, shots) => card.reduce((sum, h) =>
  sum + (scores[h.hole] ? Math.max(0, h.par + 2 + shotsOn(h, shots) - scores[h.hole]) : 0), 0);

const USED = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 6, 6, 7, 8]; // how many of your best count, by how many you have (5.2a)
const EXTRA = { 3: -2, 4: -1, 6: -1 };
// Goes through your rounds in order. Gives your handicap now, how many rounds counted, and what it was before each round.
// shortcut: only full 18-hole rounds count, add 9-hole ones if the club publishes ratings for each nine
export function handicaps(rounds, cards) {
  let index = null, best = [], counted = 0, lastDate;
  const before = new Map(), history = [];
  for (const r of [...rounds].sort((a, b) => a.date - b.date)) {
    before.set(r, index);
    const card = cards[r.tees], [rating, slope] = RATINGS[r.tees];
    if (!card.every(h => r.scores[h.hole])) continue;
    const shots = index === null ? null : courseHandicap(index, r.tees, card);
    // The most a hole can count for: par + 5 at first, then two over par after your shots (3.1)
    const gross = card.reduce((sum, h) => sum + Math.min(r.scores[h.hole], h.par + (shots === null ? 5 : Math.min(5, 2 + shotsOn(h, shots)))), 0);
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
    lastDate = r.date;
  }
  return { index, counted, before };
}
