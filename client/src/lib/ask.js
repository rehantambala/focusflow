// What the Ask your notes screen decides without drawing it: what is sent, and which state an answer or an error puts the screen in.
import { t } from "./i18n.js";
export const LIMIT = 500;
export const askBody = (question, decks) => ({ question: question.trim(), ...(decks.length && { decks }) });
export const passageLine = (title, page) => t("{title}, page {n}", { title, n: page });
// found: an answer with quotations. none: the notes do not answer it. limit: a limit was reached, so trying again at once cannot help. error: anything else.
export function askState(d, e) {
  if (e) return { state: e.status === 429 ? "limit" : "error", message: e.message };
  return d?.found && d.citations?.length ? { state: "found", data: { passages: [], ...d } } : { state: "none", data: { ...d, searched: { decks: 0, passages: 0, ...d?.searched } } };
}
