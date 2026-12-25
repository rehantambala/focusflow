import test from "node:test"; import assert from "node:assert/strict";
import { plan, phaseOf, masteryFrom, resolveDeadline, PlannerError } from "../study/planner.js";
import { loadSyllabus } from "../study/syllabus.js";

const UNITS = loadSyllabus("jee_main.2027").units, NOW = new Date("2026-12-12T03:30:00Z");
const inDays = n => new Date(+NOW + n * 864e5), ids = list => list.map(x => x.topicId ?? x.id);
const flat = value => Object.fromEntries(UNITS.map(u => [u.id, value]));
const sane = out => { for (const d of out.days) { assert.equal(d.minutes, d.tasks.reduce((n, t) => n + t.minutes, 0)); assert.ok(d.tasks.every(t => t.minutes >= 10 && t.reason)); } };

test("40 days and 54 units: a feasibility report and daily sessions within the limit", () => {
  const { days, feasibility: f } = plan(UNITS, {}, NOW, inDays(40));
  sane({ days }); assert.equal(days.length, 40); assert.equal(days[0].date, "2026-12-12"); assert.equal(days[0].phase, "consolidate"); assert.equal(days.at(-1).phase, "light");
  assert.ok(days.every(d => d.minutes <= 180));
  assert.equal(f.hoursNeeded, 162); assert.ok(f.hoursAvailable <= 120); assert.equal(f.shortfallHours, Math.round((162 - f.hoursAvailable) * 10) / 10);
  assert.ok(!f.feasible && f.deferred.length > 0);
});

test("a goal of 6 hours is one sitting, and what does not fit is listed", () => {
  const { days, feasibility: f } = plan(UNITS, {}, NOW, { within: { value: 6, unit: "hours" } });
  sane({ days }); assert.equal(days.length, 1); assert.equal(days[0].minutes, 360);
  assert.equal(f.hoursAvailable, 6); assert.equal(f.shortfallHours, 156); assert.equal(f.deferred.length, 52); assert.equal(days[0].tasks.length, 2);
});

test("a moment passing after a 6-hour goal is set does not cost a topic", () => {
  const set = resolveDeadline({ within: { value: 6, unit: "hours" } }, NOW), out = plan(UNITS, {}, new Date(+NOW + 40), set);
  assert.equal(out.days[0].minutes, 360); assert.equal(out.feasibility.deferred.length, 52);
});

test("a goal in days and an exam date both work", () => {
  assert.equal(plan(UNITS, {}, NOW, { within: { value: 3, unit: "days" } }).feasibility.hoursAvailable, 9);
  assert.equal(plan(UNITS, {}, NOW, "2026-12-15T03:30:00Z").feasibility.hoursAvailable, 9);
  assert.throws(() => resolveDeadline({ within: { value: 2, unit: "weeks" } }, NOW), PlannerError);
  assert.throws(() => resolveDeadline("soon", NOW), PlannerError);
});

test("the best known topics are put off first", () => {
  const mastery = { ...flat(0), "jee-math-01": 1, "jee-math-02": 0.5 };
  const { feasibility: f } = plan(UNITS, mastery, NOW, inDays(40));
  assert.deepEqual(ids(f.deferred).slice(0, 2), ["jee-math-01", "jee-math-02"]);
});

test("a missed day is planned again from what remains, with nothing overdue", () => {
  const first = plan(UNITS, {}, NOW, inDays(40)), later = plan(UNITS, {}, inDays(1), inDays(40));
  assert.equal(later.days[0].date, "2026-12-13"); assert.equal(later.days.length, 39);
  assert.deepEqual(ids(later.days[0].tasks), ids(first.days[0].tasks)); // the same session, not two sessions in one day
  assert.ok(later.days[0].minutes <= 180); assert.ok(later.feasibility.shortfallHours > first.feasibility.shortfallHours);
});

test("all topics mastered: light revision and no shortfall", () => {
  const { days, feasibility: f } = plan(UNITS, flat(1), NOW, inDays(40));
  sane({ days }); assert.equal(f.shortfallHours, 0); assert.deepEqual(f.deferred, []); assert.ok(f.hoursNeeded < 40); assert.ok(days[0].tasks.length > 0);
});

test("no topics: no days and nothing needed", () => {
  const { days, feasibility: f } = plan([], {}, NOW, inDays(10));
  assert.deepEqual(days, []); assert.equal(f.hoursNeeded, 0); assert.equal(f.shortfallHours, 0);
});

test("a deadline that has passed shows the whole shortfall", () => {
  const { days, feasibility: f } = plan(UNITS, {}, NOW, inDays(-1));
  assert.deepEqual(days, []); assert.equal(f.shortfallHours, 162); assert.equal(f.deferred.length, 54);
});

test("published weights change the hours; missing ones count as equal", () => {
  const two = [{ id: "a", name: "A", weight: 3 }, { id: "b", name: "B", weight: null }];
  assert.equal(plan(two, {}, NOW, inDays(20)).feasibility.hoursNeeded, 12);
});

test("phases change at 90, 30 and 7 days", () => {
  assert.deepEqual([91, 90, 30, 29, 7, 6.9].map(phaseOf), ["build", "consolidate", "consolidate", "revise", "revise", "light"]);
});

test("mastery comes from tagged attempts, then the learner's rating, then nothing", () => {
  const topics = [{ id: "a", name: "Optics" }, { id: "b", name: "Waves" }, { id: "c", name: "Heat" }];
  assert.deepEqual({ ...masteryFrom(topics, [{ topic: "optics", correct: 1, total: 4 }], { a: 3, b: 2 }) }, { a: 0.25, b: 2 / 3, c: 0 });
});

test("the same input gives the same plan", () => {
  assert.deepEqual(plan(UNITS, {}, NOW, inDays(100)), plan(UNITS, {}, NOW, inDays(100)));
});

test("topics named after an object's own parts are planned like any other", () => {
  const names = ["__proto__", "constructor", "prototype", "toString"], list = names.map(id => ({ id, name: id })), mastery = masteryFrom(list);
  for (const id of names) assert.equal(mastery[id], 0, id);
  const out = plan(list, mastery, new Date("2026-12-01T00:00:00Z"), "2026-12-11T00:00:00Z", { studied: {} });
  assert.equal(out.feasibility.hoursNeeded, 12); assert.deepEqual(new Set(out.days.flatMap(d => d.tasks).map(t => t.topicId).filter(Boolean)), new Set(names)); assert.equal({}.minutes, undefined);
  for (const unit of ["constructor", "__proto__", { toString: null }]) assert.throws(() => resolveDeadline({ within: { value: 5, unit } }, new Date()), PlannerError);
});
