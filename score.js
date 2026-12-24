// Adds up the holes played so far. Scores are { hole number: strokes }.
export function total(card, scores) {
  const played = card.filter(h => scores[h.hole]);
  const add = f => played.reduce((sum, h) => sum + f(h), 0);
  const strokes = add(h => scores[h.hole]), par = add(h => h.par);
  return { holes: played.length, strokes, toPar: strokes - par };
}
export const toParText = n => n === 0 ? "Level" : n > 0 ? "+" + n : "−" + -n;
