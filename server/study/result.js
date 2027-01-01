// What one session showed, from the answers that were stored for it. No database, clock or model.
import { cardAt } from "./cards.js"; import { ANALYSIS } from "./analyst.js";

export const WELL_FROM = 0.8, LINE_MAX = 3; // the map of Progress calls a topic strong from four in five; and the most topics named in one line
const VERDICT = a => a.verdict || (a.right ? "right" : "wrong");
// Wrong and sure first, the surest before the others; then the other wrong ones, then partly right, then right. Within each, as they were answered.
const place = x => (x.verdict === "right" ? 9 : x.level >= 2 ? 3 - x.level : x.verdict === "wrong" ? 4 : 5);
const soonest = (...dates) => dates.filter(Boolean).map(d => +new Date(d)).sort((a, b) => a - b)[0];

// rows: the stored answers of one session. decks: the learner's own materials they are about. mistakes: the open entries of the mistake book, by questionId. named, cardNamed: how an entry is named.
export function resultItems(rows, decks, mistakes, { named, cardNamed }) {
  const by = new Map(decks.map(d => [String(d._id), d]));
  const items = rows.flatMap(a => {
    const deck = by.get(a.deck), both = { deck: a.deck, topic: a.topic, verdict: VERDICT(a), level: a.certainty || 0 };
    if (a.kind === "recall") {
      const c = a.card && cardAt(deck?.cards, a.card); if (!c) return [];
      const at = soonest(c.due, mistakes.get(cardNamed(a.deck, a.card))?.retryAt);
      return [{ ...both, kind: "recall", card: a.card, q: c.q, typed: a.typed || "", answer: c.a, missing: a.missing || "", by: a.by || "you", ...(Number.isInteger(a.grade) && { grade: a.grade }), ...(Number.isInteger(a.suggested) && { suggested: a.suggested }), returnsAt: at ? new Date(at) : null }];
    }
    const m = deck?.mcqs?.[a.qIndex]; if (!m || a.outcome === "unattempted") return [];
    return [{ ...both, kind: "mixed", i: a.qIndex, q: m.q, type: m.type || "mcq", options: m.options, unit: m.unit, chosen: a.chosen, answer: m.answer, by: "app", returnsAt: mistakes.get(named(a.deck, a.qIndex))?.retryAt || null }];
  });
  return items.map((x, i) => [x, i]).sort(([a, i], [b, j]) => place(a) - place(b) || i - j).map(([x]) => x);
}
// Which of the session's topics go well and which need work, from every stored answer to them (analyst.js). A topic with fewer than three answers is not judged.
export function resultLines(topics, totals) {
  const key = s => String(s ?? "").trim().toLowerCase(), by = new Map(totals.map(t => [key(t.id), t])), mine = [...new Map(topics.map(t => [key(t), t])).entries()].map(([k, topic]) => ({ topic, attempts: by.get(k)?.attempts || 0, correct: by.get(k)?.correct || 0, accuracy: by.get(k)?.accuracy || 0 }));
  const judged = mine.filter(t => t.attempts >= ANALYSIS.minAttempts), down = (a, b) => b.accuracy - a.accuracy || b.attempts - a.attempts;
  return { well: judged.filter(t => t.accuracy >= WELL_FROM).sort(down).slice(0, LINE_MAX), work: judged.filter(t => t.accuracy < WELL_FROM).sort((a, b) => -down(a, b)).slice(0, LINE_MAX), early: mine.filter(t => t.attempts < ANALYSIS.minAttempts).map(t => t.topic) };
}
// The one thing to do next: what is due in the mistake book, then cards, then questions, then what the session itself put in the book.
export function nextStep({ mistakes = 0, cards = 0, questions = 0, entered = 0 }) {
  return mistakes ? { do: "mistakes", n: mistakes } : cards ? { do: "cards", n: cards } : questions ? { do: "questions", n: questions } : entered ? { do: "book", n: entered } : { do: "rest", n: 0 };
}
