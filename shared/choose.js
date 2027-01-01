// Which study methods suit this hour, this far from the exam. The first row that matches wins. No database, clock or model: the caller gives the numbers,
// so the server (GET /api/today) and the preview on the Methods screen always agree. It returns ids, minutes and a reason key; the screens hold the words.
//   days: calendar days to the exam, or null; hour: the learner's local hour; stopHour: their own; mode: from todayView;
//   on: the methods switched on in Settings; due: cards due now; mistakes: open entries of the mistake book; unseen: questions not answered yet.
const NEEDS = { // each method: its switch in Settings (some have none), and what it must have to work on
  recall: ["answerFirst", c => c.due + c.unseen], spaced: ["spacedReview", c => c.due], mix: ["mixedPractice", c => c.unseen], explain: [null, c => c.unseen], predict: ["answerFirst", c => c.unseen],
  sure: [null, c => c.unseen], book: ["notebook", c => c.mistakes], sheet: ["redSheet", c => c.due], mock: [null, c => c.unseen] };
export const IDS = Object.keys(NEEDS), KINDS = ["mcq", "several", "number"], MINUTES = [10, 15, 25, 40];
const row = (reason, ids, kind, minutes, rest) => ({ reason, ids, kind, minutes, rest });
const QUIET = ["spaced", "book", "sheet"], OPEN = ["recall", "mix", "spaced", "book", "explain", "sure", "sheet"]; // what may stand in: in a quiet row, nothing new
const KIND = { spaced: "cards", sheet: "cards", book: "mistakes", mock: "mock" }; // a method that decides its own kind of question
export const partOf = hour => (hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening");
const ROWS = {
  week: { morning: [["mock", "sure"], "mock", 25, OPEN], afternoon: [["book", "mix"], "several", 40, OPEN], evening: [["spaced", "sheet"], "cards", 25, QUIET] },
  month: { morning: [["recall", "explain"], "mcq", 40, OPEN], afternoon: [["mix", "sure"], "several", 40, OPEN], evening: [["spaced", "book"], "cards", 25, QUIET] },
  long: { morning: [["predict", "recall"], "mcq", 40, OPEN], afternoon: [["explain", "mix"], "number", 40, OPEN], evening: [["spaced", "recall"], "cards", 25, QUIET] } };
function rowFor(days, hour) {
  if (days === 1) return row("eve", ["book", "sheet"], "mistakes", 15, []);
  if (hour >= 21) return row("short", ["book", "spaced"], "cards", 10, QUIET);
  const span = days == null || days > 30 ? "long" : days > 7 ? "month" : "week", part = partOf(hour); return row(`${span}-${part}`, ...ROWS[span][part]);
}
export function choose({ days = null, hour, stopHour = 21, mode = "normal", on = {}, due = 0, mistakes = 0, unseen = 0 }) {
  const stop = reason => ({ stop: true, ids: [], kind: null, minutes: 0, reason });
  if (days != null && days < 0) return stop("passed");
  if (mode === "late" || hour >= stopHour) return stop("late");
  if (days === 0) return stop("examday");
  const r = rowFor(days, hour), counts = { due, mistakes, unseen }, fits = id => { const [name, work] = NEEDS[id]; return (!name || on[name] !== false) && work(counts) > 0; };
  // On the evening before, the book is the only study offered; the red sheet covers its answers and gives nothing by itself.
  const ids = r.reason === "eve" ? (fits("book") ? r.ids.filter(id => id === "book" || on.redSheet !== false) : []) : [...new Set([...r.ids, ...r.rest])].filter(fits).slice(0, 2);
  if (!ids.length) return { stop: false, ids, kind: null, minutes: r.minutes, reason: r.reason === "eve" ? "eve" : "nothing" };
  const first = ids[0], kind = KIND[first] || (["mcq", "several", "number"].includes(r.kind) ? r.kind : "mcq");
  return { stop: false, ids, kind, minutes: r.minutes, reason: r.reason, changed: r.ids.some((id, i) => ids[i] !== id) || undefined };
}
