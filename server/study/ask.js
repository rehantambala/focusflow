// What "Ask your notes" decides in code: what a question may be, which uploads are searched, whether the notes answer it, and which quotations stand.
import { withSources } from "./evidence.js"; import { oid } from "../core/security.js";

export const QUESTION_CHARS = 500, TOP = 8, MOST = 20;
export const NOT_FOUND = "Your notes do not answer this.";
// PROVISIONAL: measured, and no value of it separates the questions the notes answer from the others (docs/retrieval-evaluation.md, C). The best score there is, first in both searches, is 2/61 = 0.0328; first in one search alone is 1/61 = 0.0164.
export const MIN_SCORE = (v => (v !== undefined && v !== "" && Number.isFinite(+v) && +v >= 0 ? +v : 0.02))(process.env.RETRIEVAL_MIN_SCORE);

export function readQuestion(body) {
  const question = typeof body?.question === "string" ? body.question.replace(/\p{Cc}/gu, " ").trim() : "";
  if (!question) return { error: "Write a question first." };
  if (question.length > QUESTION_CHARS) return { error: `A question can have at most ${QUESTION_CHARS} characters.` };
  const top = Number.isInteger(body.topK) ? Math.min(MOST, Math.max(1, body.topK)) : TOP;
  return { question, top };
}
// The uploads to search: the account's own, narrowed to the ids the browser sent. null: one of those is not the account's, or is no id at all.
export function allowedFrom(own, asked) {
  const ids = own.map(d => String(d._id)); if (asked === undefined || asked === null) return ids;
  if (!Array.isArray(asked)) return null;
  const mine = new Set(ids), wanted = [...new Set(asked)];
  return wanted.every(x => oid(x) && mine.has(x.toLowerCase())) ? wanted.map(x => x.toLowerCase()) : null;
}
export const notFound = searched => ({ found: false, answer: NOT_FOUND, citations: [], searched });
// The passages shown are the ones the model was given; all are the asker's own.
// The answer with the quotations that are in the passages sent. An answer with none is not shown: unlike a card, it has nothing else to stand on.
export function answerFrom(out, hits, searched) {
  const pages = hits.map((h, i) => ({ n: i + 1, text: h.text })), answer = typeof out?.answer === "string" ? out.answer.trim().slice(0, 4000) : "";
  const sound = withSources((Array.isArray(out?.quotes) ? out.quotes : []).slice(0, MOST).map(x => ({ page: x?.passage, quote: x?.quote })), pages).filter(x => x.src.status !== "unverified").map(x => x.src);
  const citations = sound.map(s => ({ deckId: hits[s.page - 1].deck, page: hits[s.page - 1].page, quote: s.quote })).filter((c, i, all) => all.findIndex(o => o.deckId === c.deckId && o.page === c.page && o.quote === c.quote) === i);
  return out?.found === false || !answer || !citations.length ? notFound(searched) : { found: true, answer, citations, searched, passages: hits.map(h => ({ deckId: h.deck, page: h.page, text: h.text })) };
}
