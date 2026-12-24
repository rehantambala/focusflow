import { daysBetween, longDay, todayStr } from "./dates.js"; import { t, tn } from "./i18n.js"; import { answerText, kindOf } from "./session.js";
// The four causes, as the server stores them, with the short tag, the words a learner chooses from, and the tag kept with the answer itself.
export const CAUSES = [{ id: "concept", tag: "Concept", label: "I did not know the idea", type: "did-not-know" }, { id: "careless", tag: "Careless", label: "A careless slip", type: "slip" }, { id: "misread", tag: "Misread", label: "I misread it", type: "misread" }, { id: "formula", tag: "Formula", label: "I forgot the formula", type: "formula" }];
export const causeTag = id => { const c = CAUSES.find(x => x.id === id); return c ? t(c.tag) : t("No cause named"); };
// When an entry comes back, in study days on the learner's own calendar.
export const daysTo = (at, now = Date.now()) => daysBetween(todayStr(now), todayStr(+new Date(at)));
export function returnLine(at, now = Date.now()) { const n = daysTo(at, now); return n <= 0 ? t("It comes back today.") : n === 1 ? t("It comes back tomorrow.") : tn(n, "It comes back in {n} day.", "It comes back in {n} days."); }
export function backLine(e, now = Date.now()) {
  const n = daysTo(e.retryAt, now);
  return e.due || n <= 0 ? t("Back: today") : n === 1 ? t("Back: tomorrow") : tn(n, "Back: in {n} day", "Back: in {n} days");
}
export const choseLine = certainty => t(certainty === 3 ? "You chose {chosen}, and you were certain. The answer is {answer}." : certainty === 2 ? "You chose {chosen}, and you were fairly sure. The answer is {answer}."
  : certainty === 1 ? "You chose {chosen}, and you were guessing. The answer is {answer}." : "You chose {chosen}. The answer is {answer}.");
// The same for a card, with its date: "Back in 3 days, on Monday 28 December."
export function backOn(due, now = Date.now()) { const n = daysTo(due, now), day = longDay(todayStr(+new Date(due))); return n <= 0 ? t("Back today.") : n === 1 ? t("Back tomorrow, {day}.", { day }) : tn(n, "Back in {n} day, on {day}.", "Back in {n} days, on {day}.", { day }); }
// The words of an answer: the option itself for one choice, letters for several, the number for a numerical question.
export const wordsOf = (e, pick) => (kindOf(e) === "mcq" ? String(e.options?.[pick] ?? "").replace(/\.$/, "") : answerText(e, pick));
// The most common cause: its name and count, or null while none has been named. A tie goes to the first in the list.
export function commonest(byCause) { const top = CAUSES.map(c => [c, byCause?.[c.id] || 0]).sort((a, b) => b[1] - a[1])[0]; return top[1] ? { cause: top[0], n: top[1] } : null; }
