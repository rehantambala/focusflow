// The order of a review session: topics take turns, the most urgent first within each, and never three in a row from one topic while
// another still has something due. The same input always gives the same order.
export function interleaveTopics(items, key, n = items.length) {
  const groups = new Map();
  items.forEach((item, at) => { const k = key(item); if (!groups.has(k)) groups.set(k, { k, rows: [], used: -1 }); groups.get(k).rows.push({ item, at }); });
  const out = [], last = [];
  while (out.length < n) {
    const live = [...groups.values()].filter(g => g.rows.length); if (!live.length) break;
    const run = last.length === 2 && last[0] === last[1] ? last[0] : undefined;
    const open = live.filter(g => g.k !== run), from = open.length ? open : live, total = live.reduce((s, g) => s + g.rows.length, 0);
    // A topic with more than twice as much waiting as all the others together is taken now, or it would be left to run on at the end.
    const pressing = from.find(g => g.rows.length > 2 * (total - g.rows.length) && total > g.rows.length);
    const next = pressing || from.reduce((a, b) => (b.used < a.used || (b.used === a.used && b.rows[0].at < a.rows[0].at) ? b : a));
    next.used = out.length; out.push(next.rows.shift().item); last.push(next.k); if (last.length > 2) last.shift();
  }
  return out;
}
