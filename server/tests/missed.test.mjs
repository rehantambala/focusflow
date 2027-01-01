// A day that was not done, in a starter plan: its topics are planned again from today. Real routes and a temporary MongoDB.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { skip, start } from "./mongo.mjs";
let s; before(async () => { if (!skip) s = await start("missed", 28900 + (process.pid % 90)); }); after(async () => { if (!skip) await s.stop(); });
const shift = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10), LINE = "missedOn";
const cardsOn = names => names.map(topic => ({ topic, q: "q", a: "a" })), task = (topic, kind = "cards") => ({ topic, kind, minutes: 20, reason: "Your material has the most cards here." });
const NAMES = ["Heat", "Light", "Sound", "Waves", "Optics", "Motion"], topicsOf = d => (d?.tasks || []).map(t => t.topic);
// A starter plan that began `ago` days back, two topics a day in turn, for an exam `ahead` days from today.
async function learner({ ago, ahead, change = d => d, names = NAMES }) {
  const who = await s.person(), today = (await s.call(who, "GET", "/me/week")).d.today, last = shift(today, ahead);
  await s.app.Deck.create({ user: who.id, title: "Notes", status: "ready", cards: cardsOn(names) });
  const days = []; for (let i = 0, k = 0; shift(today, i - ago) <= last; i++, k += 2) days.push(change({ date: shift(today, i - ago), minutes: 40, tasks: [task(names[k % names.length]), task(names[(k + 1) % names.length])] }, i - ago));
  await s.app.User.updateOne({ _id: who.id }, { examDate: new Date(last + "T00:00:00Z"), plan: { source: "starter", weakTopics: [], days } });
  return { who, today, last, old: days, plan: async () => (await s.call(who, "GET", "/plan")).d };
}
const on = (p, date) => p.days.find(d => d.date === date);

test("one missed day: what was planned yesterday is planned again from today", { skip }, async () => {
  const { who, today, last, old, plan } = await learner({ ago: 1, ahead: 20 }), p = await plan();
  assert.deepEqual(topicsOf(on(p, today)), topicsOf(old[0]), "yesterday's topics come first"); assert.deepEqual(topicsOf(on(p, shift(today, 1))), topicsOf(old[1]), "then the topics that were to come");
  assert.equal(on(p, shift(today, -1)), undefined, "the missed day is not shown"); assert.equal(p[LINE], today); assert.equal(p.source, "starter"); assert.equal(p.days.at(-1).date, last);
  assert.deepEqual(topicsOf((await s.call(who, "GET", "/today")).d.day), topicsOf(old[0])); assert.equal((await s.call(who, "GET", "/today")).d.missed, true);
});
test("several missed days: every topic comes back once, in order, and the exam date is not passed", { skip }, async () => {
  const { today, last, plan } = await learner({ ago: 5, ahead: 12 }), p = await plan(), next = p.days.filter(d => !d.rest).slice(0, 3).flatMap(topicsOf);
  assert.deepEqual(next, NAMES); assert.ok(p.days.every(d => d.date >= today && d.date <= last)); assert.ok(p.days.every(d => d.minutes <= 60), "the missed work is not piled onto one day");
});
test("a completed day stays completed and is not planned again because of it", { skip }, async () => {
  const { today, old, plan } = await learner({ ago: 2, ahead: 20, change: (d, n) => (n === -2 ? { ...d, status: "done", note: "Complete." } : d) }), p = await plan();
  assert.equal(on(p, shift(today, -2)).status, "done"); assert.deepEqual(topicsOf(on(p, today)), topicsOf(old[1])); assert.equal(on(p, shift(today, -1)), undefined);
});
test("with every past day complete, skipped or free, nothing changes and nothing is said", { skip }, async () => {
  const { who, old, plan } = await learner({ ago: 3, ahead: 20, change: (d, n) => (n === -3 ? { ...d, status: "done" } : n === -2 ? { ...d, rest: true, tasks: [], minutes: 0, status: "skipped" } : n === -1 ? { ...d, rest: true, tasks: [], minutes: 0 } : d) }), p = await plan();
  assert.deepEqual(p.days, old); assert.equal(p[LINE], undefined); assert.equal("missed" in (await s.call(who, "GET", "/today")).d, false);
});
test("the learner's own changes to today and later stay as they are", { skip }, async () => {
  const { who, today, old, plan } = await learner({ ago: 1, ahead: 20 }), patch = (n, action) => s.app.User.findById(who.id).then(async u => { const { changeDay } = await import("../study/planday.js"); u.plan = changeDay(u.plan, { date: shift(today, n), action, today, examDate: shift(today, 20) }); u.markModified("plan"); await u.save(); return u.plan; });
  await patch(0, "shorten"); await patch(2, "skip"); const mine = await patch(4, "defer"), p = await plan();
  for (const n of [0, 2, 4, 5]) assert.deepEqual(on(p, shift(today, n)), on(mine, shift(today, n)), `day ${n}`);
  assert.deepEqual(topicsOf(on(p, shift(today, 1))), topicsOf(old[0]), "the missed topics take the first day the learner left alone"); assert.equal(p.edited, true, "a later upload still does not replace it");
});
test("the day before the exam: the missed topics are read today, and nothing is planned after the exam", { skip }, async () => {
  const { today, last, old, plan } = await learner({ ago: 1, ahead: 1 }), p = await plan();
  assert.deepEqual(topicsOf(on(p, today)), topicsOf(old[0])); assert.ok(on(p, today).tasks.every(t => t.kind === "read")); assert.ok(p.days.every(d => d.date >= today && d.date <= last));
});
test("two requests on one day, together or one after the other, change nothing twice", { skip }, async () => {
  const { who, plan } = await learner({ ago: 3, ahead: 20 }); const [a, b] = await Promise.all([plan(), plan()]); assert.deepEqual(a, b); await s.call(who, "GET", "/today"); assert.deepEqual(await plan(), a);
  await s.call(who, "PATCH", "/plan/day", { date: a.days[0].date, action: "complete" }); const done = await plan(); assert.equal(done.days[0].status, "done"); assert.deepEqual(done.days.slice(1), a.days.slice(1));
});
test("a free day stays free, and a mixed test stays on its day", { skip }, async () => {
  const { today, plan } = await learner({ ago: 1, ahead: 20, change: (d, n) => (n === 2 ? { date: d.date, minutes: 0, rest: true, tasks: [] } : n === 3 ? { ...d, minutes: 60, tasks: [...d.tasks, task("All topics", "test")] } : d) }), p = await plan();
  assert.equal(on(p, shift(today, 2)).rest, true); assert.equal(on(p, shift(today, 3)).tasks.at(-1).kind, "test"); assert.equal(on(p, shift(today, 1)).rest, undefined);
});
test("the planner's own plan says it too, and keeps its completed days", { skip }, async () => {
  const who = await s.person(), today = (await s.call(who, "GET", "/me/week")).d.today; await s.app.Deck.create({ user: who.id, title: "Notes", status: "ready", cards: cardsOn(NAMES) });
  await s.call(who, "PATCH", "/me", { examDate: shift(today, 30) }); await s.call(who, "POST", "/plan/rebuild", { syllabus: "material" }); const u = await s.app.User.findById(who.id), tasks = u.plan.days[0].tasks;
  u.plan = { ...u.plan, builtOn: shift(today, -2), days: [{ date: shift(today, -2), status: "done", minutes: 60, tasks }, { date: shift(today, -1), minutes: 60, tasks }, ...u.plan.days] }; await u.save();
  const p = (await s.call(who, "GET", "/plan")).d; assert.equal(p[LINE], today); assert.equal(on(p, shift(today, -2)).status, "done"); assert.equal(on(p, shift(today, -1)), undefined);
  const once = p.input.studied; await s.call(who, "POST", "/plan/rebuild", { syllabus: "material" }); assert.deepEqual((await s.call(who, "GET", "/plan")).d.input.studied, once, "a completed day is counted once");
  assert.equal((await s.call(null, "GET", "/plan")).s, 401);
});
