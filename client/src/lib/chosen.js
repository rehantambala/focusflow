// The words and the way in for the methods the server chose (shared/choose.js). It returns ids and a reason key; everything a learner reads is here.
import { t } from "./i18n.js";
export const NAMES = { recall: "Recall", spaced: "Spaced review", mix: "Mixing", explain: "Explain why", predict: "Predict first", sure: "Certainty", book: "Mistake book", sheet: "Red sheet", mock: "Full paper" };
const AS = { mcq: "One answer", several: "Several answers", number: "A number", cards: "Recall cards", mock: "Mock test", mistakes: "Say it aloud" };
export const ART_OF = { recall: "fan", spaced: "cal", mix: "mix", explain: "talk", predict: "guess", sure: "sure", book: "book", sheet: "sheet", mock: "clockk" };
const WHY = {
  "long-morning": "More than a month, in the morning: there is time to learn something new.", "long-afternoon": "More than a month, in the afternoon: questions to work out, with reasons.", "long-evening": "More than a month, in the evening: a short review of what is due.",
  "month-morning": "A month or less, in the morning: recall, and say why.", "month-afternoon": "A month or less, in the afternoon: topics are mixed, as they are in the paper.", "month-evening": "A month or less, in the evening: what is due, then what you got wrong.",
  "week-morning": "The last week, in the morning: a paper, with the clock running.", "week-afternoon": "The last week, in the afternoon: your mistakes, mixed across topics.", "week-evening": "The last week, in the evening: what is due, and no new topics.",
  eve: "It is the day before. Nothing new is set; you see only the mistake book.", short: "It is late, so the session is short and holds nothing new.",
  late: "It is past your stop time. Nothing is set, so that you sleep.", examday: "It is examination day. Nothing is set.", passed: "Your exam has passed. Nothing is set.",
  nothing: "Nothing is due and no question is new." };
const CHANGED = "The usual methods for this hour are switched off or have nothing to give, so these take their place.";
export const names = c => c.ids.map(id => t(NAMES[id])), kindName = c => (c.kind ? t(AS[c.kind]) : ""), why = c => t(c.changed ? CHANGED : WHY[c.reason] || WHY.nothing);
// What GET /api/session is asked for, or null where the first method opens a page of its own.
export function request(c, { due = 0 } = {}) {
  if (["book", "mock", "sheet"].includes(c.ids[0])) return null;
  const fresh = ["mcq", "several", "number"].includes(c.kind), mode = !fresh && c.ids.length ? "recall" : c.ids.includes("recall") && due > 0 ? "both" : c.ids.length ? "mixed" : "both";
  return `minutes=${c.minutes || 25}&mode=${mode}${fresh ? `&kind=${c.kind}` : ""}`;
}
export const linkFor = (c, more) => ({ book: "#app/notebook", mock: "#app/test", sheet: "#app/red-sheet" })[c.ids[0]] || "#app/session?new=1&" + request(c, more);
