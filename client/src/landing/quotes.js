// The quotation of the day. Every entry in data/quotes.json was matched word for word against the addresses in its `verifiedBy`.
// Add one only after doing the same; a line that cannot be sourced stays out.
import QUOTES from "../data/quotes.json" with { type: "json" };
export { QUOTES };
const DAY = 864e5, IST = 5.5 * 36e5; // India keeps no summer time
export const dayNumber = (d = new Date()) => Math.floor((+d + IST) / DAY);
// Portraits take over once seven entries have one.
export const poolOf = list => { const shown = list.filter(q => q.portrait); return shown.length >= 7 ? shown : list; };
const hash = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
// A fixed shuffle that takes each author's first line before anyone's second, so one author does not come two days running.
export const orderOf = list => { const seen = {}; return list.map(q => ({ q, turn: (seen[q.slug] = (seen[q.slug] ?? -1) + 1), h: hash(q.slug) }))
  .sort((a, b) => a.turn - b.turn || a.h - b.h || a.q.id.localeCompare(b.q.id)).map(x => x.q); };
export function quoteFor(d = new Date(), list = QUOTES) {
  const order = orderOf(poolOf(list)), n = dayNumber(d);
  return order[((n % order.length) + order.length) % order.length];
}
export const sourceText = q => [q.source.work, q.source.year, q.source.location].filter(Boolean).join(", ") + (q.translator ? `. Translated by ${q.translator}` : "");
