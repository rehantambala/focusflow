// What deleting one deck takes with it: the answers that came from it, and the totals built from them. No database, clock or model.
// A new answer carries the id of its deck. An older one carries none, and goes when its topic is in no deck that remains.
import { RULES, marksFor, exactSum } from "./exams.js";
import { plain } from "../core/security.js";

const sum = (rows, k) => exactSum(rows.map(x => Number(x[k]) || 0));

// deck: the id of the deleted deck, or a list of them. legacy: false leaves rows that carry no deck id as they are. decks: those that remain, with their topics (and the marks of their questions).
// attempts, results, scores: all of one person's rows. Returns the _id of each row to remove, and the new figures of each row to keep.
export function answersToDrop({ deck, attempts, results, scores, decks, legacy = true }) {
  const dead = new Set([deck].flat());
  const kept = new Set(decks.flatMap(d => [...(d.cards || []), ...(d.mcqs || [])].map(x => plain(x.topic, 120))));
  const gone = a => dead.has(a.deck) || (legacy && !a.deck && !kept.has(a.topic)), left = attempts.filter(a => !gone(a));
  const hit = new Set(attempts.filter(gone).map(a => a.attempt).filter(Boolean)), mark = (a, t) => `${a}\n${t}`, by = new Map();
  for (const a of left) if (hit.has(a.attempt)) by.set(mark(a.attempt, a.topic), [...(by.get(mark(a.attempt, a.topic)) || []), a]);
  const out = { attempts: attempts.filter(gone).map(a => a._id), results: [], resultSet: [], scores: [], scoreSet: [], uncorrected: [] };
  for (const r of results) {
    if (!r.attempt) { if (legacy && !kept.has(r.topic)) out.results.push(r._id); continue; }   // an old total with no attempt: only its topic says where it came from
    if (!hit.has(r.attempt)) continue;
    const rows = by.get(mark(r.attempt, r.topic)) || [];
    if (!rows.length) out.results.push(r._id);
    else out.resultSet.push({ _id: r._id, set: { total: rows.length, correct: rows.filter(x => x.right).length, confidentWrong: rows.filter(x => x.certainty >= 2 && !x.right).length } });
  }
  const mcq = a => decks.find(d => String(d._id) === a.deck)?.mcqs?.[a.qIndex];
  for (const s of scores) {
    if (!hit.has(s.attempt)) continue;
    const rows = left.filter(a => a.attempt === s.attempt && a.kind === "mixed");
    if (!rows.length) { out.scores.push(s._id); continue; }
    const rule = RULES[s.rule]; if (!rule) { out.uncorrected.push(s._id); continue; }
    const marks = sum(rows.filter(x => x.outcome === "correct"), "marks"), penalty = sum(rows, "penalty");
    out.scoreSet.push({ _id: s._id, set: { marks, penalty, net: exactSum([marks, -penalty]), correct: rows.filter(x => x.outcome === "correct").length, wrong: rows.filter(x => x.outcome === "wrong").length,
      unattempted: rows.filter(x => x.outcome === "unattempted").length, maxMarks: rule.certainty ? rows.length * 3 : exactSum(rows.map(x => marksFor(rule, mcq(x)))) } });
  }
  return out;
}
