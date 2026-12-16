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
