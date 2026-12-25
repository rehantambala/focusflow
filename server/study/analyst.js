// The Analyst: what the stored answers say about each topic. A pure function: no clock, file, database or model.
export const ANALYSIS = { halfLifeDays: 14, minAttempts: 3, weakBelow: 0.6, sure: 3 }; // our own choices, not measured figures

const key = s => String(s ?? "").trim().toLowerCase();

// answers: [{ topic, right, certainty, at }], one for each answer, or totals from the database (tallies.js) with n answers and their weight in each row. unitOf gives the syllabus unit a topic name belongs to, or nothing; a name with none is its own topic.
// accuracy is weighted by recency: an answer counts half as much after each half-life.
export function analyse(answers, now, unitOf = () => undefined, options = {}) {
  const o = { ...ANALYSIS, ...options }, by = new Map();
  for (const a of answers) {
    if (!key(a.topic)) continue;
    const unit = unitOf(a.topic), id = unit || String(a.topic).trim(), at = +new Date(a.at ?? now);
    const age = Math.max(0, +now - (Number.isFinite(at) ? at : +now)) / 864e5, n = a.n ?? 1, weight = a.weight ?? 0.5 ** (age / o.halfLifeDays);
    const t = by.get(unit || key(id)) || { id, attempts: 0, correct: 0, confidentErrors: 0, mistakes: {}, weight: 0, right: 0 };
    t.attempts += n; t.weight += weight;
    if (a.right) { t.correct += n; t.right += weight; } else {
      if (a.certainty === o.sure) t.confidentErrors += n;
      if (a.errorType) t.mistakes[a.errorType] = (t.mistakes[a.errorType] || 0) + n;
    }
    by.set(unit || key(id), t);
  }
  const topics = [...by.values()].map(({ weight, right, ...t }) => ({ ...t, accuracy: weight ? Math.round((right / weight) * 1000) / 1000 : 0 }));
  const weak = topics.filter(t => t.attempts >= o.minAttempts && t.accuracy < o.weakBelow)
    .sort((a, b) => a.accuracy - b.accuracy || b.confidentErrors - a.confidentErrors || b.attempts - a.attempts || a.id.localeCompare(b.id));
  return { topics, weak };
}

// Topic names to unit ids, from the learner's tagged cards: the unit most of a name's cards are filed under.
export function unitsByName(decks, known) {
  const votes = new Map();
  for (const c of decks.flatMap(d => d.cards || [])) {
    if (!known.has(c.topicId) || !key(c.topic)) continue;
    const v = votes.get(key(c.topic)) || new Map(); v.set(c.topicId, (v.get(c.topicId) || 0) + 1); votes.set(key(c.topic), v);
  }
  const map = new Map([...votes].map(([name, v]) => [name, [...v].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]]));
  return name => map.get(key(name));
}
