// The learner's week, Monday to Sunday, from what was stored. No database, clock or model.
import { shiftDate, studyDate } from "../../shared/studyday.js"; import { weekStart } from "./mistakes.js";
export const REST_DAYS = ["none", "sunday", "saturday"], DAILY_GOALS = [30, 55, 90], DEFAULT_GOAL = 55;
const clock = me => [me?.timezone, me?.rolloverHour ?? undefined], restOn = { saturday: 5, sunday: 6 }; // places in a week that starts on Monday

// logs: [{ at, seconds }], one for each finished session or paper. finished: the dates of plan days marked complete.
// A day is "done" when something was finished on it, whatever its weekday; "rest" on the rest day with nothing finished; then "today", "next" (still to come) or "none".
export function weekView({ logs = [], finished = [], now, me }) {
  const rest = restOn[me?.preferences?.restDay], today = studyDate(now, ...clock(me)), monday = studyDate(weekStart(now, me), ...clock(me)), by = new Map();
  for (const l of logs) { const d = studyDate(new Date(l.at), ...clock(me)), x = by.get(d) || { tasks: 0, seconds: 0 }; x.tasks += 1; x.seconds += l.seconds || 0; by.set(d, x); }
  const closed = new Set(finished), days = Array.from({ length: 7 }, (_, i) => { const date = shiftDate(monday, i), x = by.get(date), done = !!x || closed.has(date);
    return { date, state: done ? "done" : i === rest ? "rest" : date === today ? "today" : date > today ? "next" : "none", isToday: date === today, minutes: Math.round((x?.seconds || 0) / 60), tasks: x?.tasks || 0 }; });
  return { today, days, studyDays: days.filter(d => d.state === "done").length, restDays: days.filter(d => d.state === "rest" && d.date <= today).length,
    restDay: REST_DAYS.includes(me?.preferences?.restDay) ? me.preferences.restDay : "none", goalMinutes: DAILY_GOALS.includes(me?.preferences?.dailyGoalMinutes) ? me.preferences.dailyGoalMinutes : DEFAULT_GOAL };
}
// The preferences a request may change: { set } with the fields to store, or { error }. A name that is not on the list refuses the whole request.
const RULES = { restDay: v => REST_DAYS.includes(v), dailyGoalMinutes: v => DAILY_GOALS.includes(v) };
export function readPreferences(body) {
  const keys = body && typeof body === "object" && !Array.isArray(body) ? Object.keys(body) : [];
  if (!keys.length || keys.some(k => !Object.hasOwn(RULES, k) || !RULES[k](body[k]))) return { error: "Those settings could not be read." };
  return { set: Object.fromEntries(keys.map(k => [`preferences.${k}`, body[k]])) };
}
// A short day: open mistakes that are due, then due cards, then one mixed question, within the minutes given. The times are the ones every session uses.
export const TASK_MINUTES = { card: .8, question: 2 };
export function shortDay({ mistakes, cards, pool, minutes = 10 }) {
  const one = pool.length ? 1 : 0; let left = minutes - one * TASK_MINUTES.question;
  const first = mistakes.slice(0, Math.floor(left / TASK_MINUTES.question)); left -= first.length * TASK_MINUTES.question;
  const taken = new Set(first.map(m => `${m.deck}:${m.i}`)), last = pool.filter(m => !taken.has(`${m.deck}:${m.i}`)).slice(0, 1);
  return { mistakes: first, recall: cards.slice(0, Math.floor(left / TASK_MINUTES.card + 1e-9)), mixed: last };
}
