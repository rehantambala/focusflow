// How far along the road to the exam today is: 0 on the first day of the first plan, 1 on the day of the exam. All three are plain "YYYY-MM-DD" dates.
// null when either end is missing, or when the exam is over: there is then no road to show.
const day = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
export function travelled(planStart, examDate, today) {
  if (!planStart || !examDate || !today) return null;
  const from = day(planStart), to = day(String(examDate).slice(0, 10)), now = day(today);
  if (![from, to, now].every(Number.isFinite) || now > to) return null;
  return to <= from ? 1 : Math.max(0, (now - from) / (to - from));
}
