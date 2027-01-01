// The learner's week, Monday to Sunday, from what was stored. No database, clock or model.
import { DEFAULT_ROLLOVER, DEFAULT_STOP, localClock, shiftDate, studyDate } from "../../shared/studyday.js"; import { weekStart } from "./mistakes.js";
export const REST_DAYS = ["none", "sunday", "saturday"], DAILY_GOALS = [30, 55, 90], DEFAULT_GOAL = 55, FOCUS_MINUTES = [0, 25, 50];
// The study methods that can be turned off, and which are on until the learner chooses.
export const METHODS = { redSheet: true, notebook: true, lookBack: true, smallStep: true, studyMeeting: false, spacedReview: true, answerFirst: true, mixedPractice: true, focusTimer: false };
// The look back at the end of a day: two choices, never free text. The small step of the week: one of four that the app can count from what is stored.
export const WORKED = ["start", "answer", "mistakes", "nothing"], CHANGE = ["earlier", "certain", "review", "break"], STEPS = ["cards", "mixed", "goal", "stop"];
export const prefsOf = me => { const p = me?.preferences || {}; return { restDay: p.restDay ?? "none", dailyGoalMinutes: p.dailyGoalMinutes ?? DEFAULT_GOAL, reminderEnabled: p.reminderEnabled ?? false, reminderTime: p.reminderTime ?? "18:00", focusTimerMinutes: p.focusTimerMinutes ?? 0,
  methods: Object.fromEntries(Object.entries(METHODS).map(([k, on]) => [k, p.methods?.[k] ?? on])) }; };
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
// On how many of this week's study days the chosen step was kept. attempts: [{ at, kind }], the answers of this week.
export function stepKept({ step, view, attempts, me }) {
  const by = new Map(view.days.filter(d => d.state === "done").map(d => [d.date, { minutes: d.minutes, list: [] }])), stop = (me?.stopHour ?? DEFAULT_STOP) * 60, opens = (me?.rolloverHour ?? DEFAULT_ROLLOVER) * 60;
  for (const a of attempts) by.get(studyDate(new Date(a.at), ...clock(me)))?.list.push(a);
  const late = a => { const { minutes } = localClock(new Date(a.at), me?.timezone); return minutes >= stop || minutes < opens; };
  const kept = { cards: d => d.list.some(a => a.kind === "recall"), mixed: d => d.list.some(a => a.kind !== "recall"), goal: d => d.minutes >= view.goalMinutes, stop: d => !d.list.some(late) }[step];
  const days = [...by.values()].map(kept); return { id: step, kept: days.filter(Boolean).length, of: days.length, days };
}
// The preferences a request may change: { set } with the fields to store, or { error }. A name that is not on the list refuses the whole request.
const yes = v => typeof v === "boolean", RULES = { restDay: v => REST_DAYS.includes(v), dailyGoalMinutes: v => DAILY_GOALS.includes(v), focusTimerMinutes: v => FOCUS_MINUTES.includes(v), reminderEnabled: yes, reminderTime: v => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v),
  methods: v => !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 0 && Object.keys(v).every(k => Object.hasOwn(METHODS, k) && yes(v[k])) };
export function readPreferences(body) {
  const keys = body && typeof body === "object" && !Array.isArray(body) ? Object.keys(body) : [];
  if (!keys.length || keys.some(k => !Object.hasOwn(RULES, k) || !RULES[k](body[k]))) return { error: "Those settings could not be read." };
  return { set: Object.fromEntries(keys.flatMap(k => (k === "methods" ? Object.entries(body.methods).map(([m, on]) => [`preferences.methods.${m}`, on]) : [[`preferences.${k}`, body[k]]]))) };
}
// A short day: open mistakes that are due, then due cards, then one mixed question, within the minutes given. The times are the ones every session uses.
export const TASK_MINUTES = { card: .8, question: 2 };
export function shortDay({ mistakes, cards, pool, minutes = 10 }) {
  const one = pool.length ? 1 : 0; let left = minutes - one * TASK_MINUTES.question;
  const first = mistakes.slice(0, Math.floor(left / TASK_MINUTES.question)); left -= first.length * TASK_MINUTES.question;
  const taken = new Set(first.map(m => `${m.deck}:${m.i}`)), last = pool.filter(m => !taken.has(`${m.deck}:${m.i}`)).slice(0, 1);
  return { mistakes: first, recall: cards.filter(c => !first.some(m => m.id && m.id === c.id)).slice(0, Math.floor(left / TASK_MINUTES.card + 1e-9)), mixed: last };
}
