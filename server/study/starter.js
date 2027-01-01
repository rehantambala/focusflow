// The starter timetable: the plan before the first mock test, from the learner's own topics. Pure: no clock, file, database or model.
import { addDays } from "./planday.js";
export const ALL_TOPICS = "All topics"; // the task of a mixed test, which belongs to no one topic
const MOST_DAYS = 60, MINUTES = 20, between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
// A day with work in it that was not marked complete. A free, skipped or moved day is none, and neither is today.
const undone = (d, today) => d.date < today && !d.rest && d.status !== "done" && d.tasks?.length > 0;
export const missedDays = (plan, today) => (plan?.days || []).filter(d => undone(d, today));
// The days that are over and stand as they were. What was not done is planned again and is not shown as late.
export const pastDays = (plan, today) => (plan?.days || []).filter(d => d.date < today && !undone(d, today));
// The learner's own changes to today and later, by date. A day that work was moved to has a note and no status.
export const ownDays = (plan, today) => new Map((plan?.days || []).filter(d => d.date >= today && (d.status || d.note)).map(d => [d.date, d]));
// The plan changed because of a missed day: the date of the change, which the screens show on that day only.
export const missedOn = (plan, today) => (missedDays(plan, today).length || plan?.missedOn === today ? { missedOn: today } : {});

// topics: the learner's own, the most cards first. first: topics that go before the turn of the others. own: days to keep. shape: whether a day of the old plan is free or has a mixed test.
function daysFrom({ topics, startOn, today, last, first = [], own = new Map(), shape = new Map() }) {
  const wait = [...first], days = []; let turn = first.length ? topics.indexOf(first.at(-1)) + 1 : 0;
  const take = not => { const i = wait.findIndex(x => x !== not); if (i >= 0) return wait.splice(i, 1)[0]; if (topics[turn % topics.length] === not) turn++; return topics[turn++ % topics.length]; };
  for (let i = 0; i < MOST_DAYS && addDays(today, i) <= last; i++) {
    const date = addDays(today, i), left = between(date, last), nth = between(startOn, date), old = shape.get(date);
    if (own.has(date)) { days.push(own.get(date)); continue; }
    if (left > 2 && (old ? old.rest : nth % 7 === 6)) { days.push({ date, minutes: 0, rest: true, tasks: [] }); continue; }
    let tasks;
    if (left <= 2) { const a = wait.shift() || topics[0], b = wait.shift() || topics.findLast(x => x !== a) || a;
      tasks = [{ topic: a, kind: "read", minutes: MINUTES, reason: "The last days are for reading, not new questions." }, { topic: b, kind: "read", minutes: MINUTES, reason: "A last read of your other main topic." }]; }
    else { const a = take(), b = take(a), test = old ? old.test : nth % 4 === 3;
      tasks = [{ topic: a, kind: "cards", minutes: MINUTES, reason: "Your material has the most cards here." }, { topic: b, kind: "cards", minutes: MINUTES, reason: "Alternated with the topic before it." }, ...(test ? [{ topic: ALL_TOPICS, kind: "test", minutes: MINUTES, reason: "A mixed test every fourth day shows what to move forward." }] : [])]; }
    days.push({ date, minutes: tasks.reduce((n, x) => n + x.minutes, 0), tasks });
  }
  return days;
}
export function starterPlan({ topics, today, last }) {
  return { source: "starter", startOn: today, builtOn: today, weakTopics: [], days: daysFrom({ topics, startOn: today, today, last }) };
}
// The same plan from today, or null when no day was missed, no topic is left, or the exam is today or over: then the stored plan stands.
// The topics that were not done come first, each once, then the rest in the order they had. Free days and mixed tests keep their dates.
export function afterMissed(plan, { topics, today, last }) {
  const missed = missedDays(plan, today); if (!missed.length || !topics.length || today >= last) return null;
  const own = ownDays(plan, today), held = new Set(topics), ahead = plan.days.filter(d => d.date >= today && !own.has(d.date));
  const names = days => days.flatMap(d => d.tasks || []).filter(t => t.kind !== "test" && held.has(t.topic)), again = [...new Set(names(missed).map(t => t.topic))], rest = names(ahead).filter(t => t.kind !== "read").map(t => t.topic);
  const startOn = plan.startOn || plan.days[0].date, shape = new Map(ahead.map(d => [d.date, { rest: !!d.rest, test: (d.tasks || []).some(t => t.kind === "test") }]));
  return { ...plan, startOn, builtOn: today, ...missedOn(plan, today), days: [...pastDays(plan, today), ...daysFrom({ topics, startOn, today, last, first: [...again, ...rest], own, shape })] };
}
