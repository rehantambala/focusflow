import { daysBetween, todayStr } from "./dates.js"; import { t, tn } from "./i18n.js"; import { answerText, kindOf } from "./session.js";
// The four causes, as the server stores them, with the short tag and the words a learner chooses from.
export const CAUSES = [{ id: "concept", tag: "Concept", label: "I did not know the idea" }, { id: "careless", tag: "Careless", label: "A careless slip" }, { id: "misread", tag: "Misread", label: "I misread it" }, { id: "formula", tag: "Formula", label: "I forgot the formula" }];
export const causeTag = id => { const c = CAUSES.find(x => x.id === id); return c ? t(c.tag) : t("No cause named"); };
// When an entry comes back, in study days on the learner's own calendar.
export function backLine(e, now = Date.now()) {
  const n = daysBetween(todayStr(now), todayStr(+new Date(e.retryAt)));
  return e.due || n <= 0 ? t("Back: today") : n === 1 ? t("Back: tomorrow") : tn(n, "Back: in {n} day", "Back: in {n} days");
}
export const choseLine = certainty => t(certainty === 3 ? "You chose {chosen}, and you were certain. The answer is {answer}." : certainty === 2 ? "You chose {chosen}, and you were fairly sure. The answer is {answer}."
  : certainty === 1 ? "You chose {chosen}, and you were guessing. The answer is {answer}." : "You chose {chosen}. The answer is {answer}.");
// The words of an answer: the option itself for one choice, letters for several, the number for a numerical question.
export const wordsOf = (e, pick) => (kindOf(e) === "mcq" ? String(e.options?.[pick] ?? "").replace(/\.$/, "") : answerText(e, pick));
// The most common cause: its name and count, or null while none has been named. A tie goes to the first in the list.
export function commonest(byCause) { const top = CAUSES.map(c => [c, byCause?.[c.id] || 0]).sort((a, b) => b[1] - a[1])[0]; return top[1] ? { cause: top[0], n: top[1] } : null; }
