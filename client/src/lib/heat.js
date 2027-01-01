// The heatmap's figures, shaped for the screen. Pure, so it can be tested.
export const STEPS = [["0", "No answers yet"], ["1", "Under 40%"], ["2", "40 to 59%"], ["3", "60 to 79%"], ["4", "80% and over"]];
export const level = a => (a == null ? 0 : a < 0.4 ? 1 : a < 0.6 ? 2 : a < 0.8 ? 3 : 4);
export const percent = a => (a == null ? "–" : `${Math.round(a * 100)}%`);

const OTHER = ["Topics not filed under a chapter", "Your topics"];
// True once any question has been answered. Until then the map would be a page of dashes, so it says what fills it instead.
export const hasAnswers = ({ units = [], other = [] } = {}) => [...units, ...other].some(c => c.attempts > 0);
// Units grouped by subject in the syllabus's order, then any topic that is filed under no chapter.
export function groups({ syllabus, subjects = [], units = [], other = [] } = {}) {
  const out = subjects.map(s => ({ id: s.id, name: s.name, cells: units.filter(u => u.subject === s.id) })).filter(g => g.cells.length);
  if (other.length) out.push({ id: "other", name: OTHER[syllabus ? 0 : 1], cells: other });
  return out;
}

// Which chapters stand behind each section of the exam paper. A section matches a syllabus subject, or else one chapter, only by its exact title
// (capitals aside); nothing is matched by likeness. The GATE paper splits the computer science subject in two: "Engineering Mathematics" is one of
// its chapters, and "Computer Science" is every other chapter of it. `cells` is null where no chapter is found, so the screen can say so.
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
export function sectionCells(sections = [], { subjects = [], units = [] } = {}) {
  const found = sections.map(({ name }) => { const subject = subjects.find(s => same(s.name, name)); return subject ? units.filter(u => u.subject === subject.id) : units.filter(u => same(u.title, name)); });
  const taken = new Set(found.flat());
  return sections.map((s, i) => { const cells = found[i].length || !same(s.name, "computer science") ? found[i] : units.filter(u => u.subject === "cs" && !taken.has(u)); return { ...s, cells: cells.length ? cells : null }; });
}
// Right answers out of all answers, over several chapters.
export const tally = cells => cells.reduce((a, c) => ({ correct: a.correct + c.correct, attempts: a.attempts + c.attempts }), { correct: 0, attempts: 0 });
// A share as a figure for a bar; 0 where nothing has been answered.
export const share = (right, of) => (of ? right / of * 100 : 0);
// Fewer answers than this say too little to judge a topic by (the analyst's own rule, server/study/analyst.js).
export const ENOUGH = 3;
// Every chapter or topic with an answer, the weakest first; of two equals, the one with more answers behind it. Those with too few answers come last.
export const weakestFirst = ({ units = [], other = [] } = {}) => [...units, ...other].filter(c => c.attempts > 0).sort((a, b) => (b.attempts >= ENOUGH) - (a.attempts >= ENOUGH) || a.accuracy - b.accuracy || b.attempts - a.attempts);
