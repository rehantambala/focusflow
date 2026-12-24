import test from "node:test"; import assert from "node:assert/strict";
import { changeDay, addDays, PlanError } from "../study/planday.js";

const task = (topic, minutes) => ({ topic, kind: "cards", minutes });
const plan = () => ({ source: "starter", days: [
  { date: "2026-12-09", minutes: 40, tasks: [task("Thermodynamics", 20), task("Electrochemistry", 20)] },
  { date: "2026-12-10", minutes: 40, tasks: [task("Organic", 20), task("Kinetics", 20)] },
  { date: "2026-12-11", minutes: 0, rest: true, tasks: [] },
  { date: "2026-12-12", minutes: 20, tasks: [task("Equilibrium", 20)] },
] });
const base = { today: "2026-12-10", examDate: "2026-12-14" };
const run = (date, action, extra = {}) => changeDay(plan(), { date, action, ...base, ...extra });
const fails = (fn, re) => assert.throws(fn, e => e instanceof PlanError && re.test(e.message));

test("complete marks today and earlier days, not later ones", () => {
  assert.equal(run("2026-12-09", "complete").days[0].status, "done");
  assert.equal(run("2026-12-10", "complete").days[1].status, "done");
  fails(() => run("2026-12-12", "complete"), /once it has started/);
});
test("shorten halves the day to the nearest five minutes, keeping each task at five or more", () => {
  const d = run("2026-12-10", "shorten").days[1];
  assert.deepEqual(d.tasks.map(t => t.minutes), [10, 10]); assert.equal(d.minutes, 20); assert.equal(d.status, "short"); assert.match(d.note, /from 40 minutes/);
});
test("shorten refuses a rest day and a day that is already ten minutes", () => {
  fails(() => run("2026-12-11", "shorten"), /rest day/);
  const p = plan(); p.days[1].tasks = [task("Organic", 10)]; p.days[1].minutes = 10;
  fails(() => changeDay(p, { date: "2026-12-10", action: "shorten", ...base }), /already as short/);
});
test("skip turns the day into a rest day without a count of what was missed", () => {
  const d = run("2026-12-10", "skip").days[1];
  assert.equal(d.rest, true); assert.equal(d.minutes, 0); assert.deepEqual(d.tasks, []); assert.equal(d.status, "skipped"); assert.doesNotMatch(d.note, /missed:/);
});
test("defer moves the tasks to the next day and leaves this one empty", () => {
  const p = run("2026-12-10", "defer"), a = p.days[1], b = p.days[2];
  assert.equal(a.rest, true); assert.equal(a.status, "deferred"); assert.match(a.note, /2026-12-11/);
  assert.equal(b.rest, false); assert.deepEqual(b.tasks.map(t => t.topic), ["Organic", "Kinetics"]); assert.equal(b.minutes, 40);
  assert.match(b.tasks[0].reason, /Moved from 2026-12-10/);
});
test("defer refuses when the next day is past the exam or not the next date", () => {
  fails(() => run("2026-12-12", "defer", { examDate: "2026-12-12" }), /no later day/);
  const p = plan(); p.days.splice(2, 1);
  fails(() => changeDay(p, { date: "2026-12-10", action: "defer", ...base }), /no later day/);
});
test("a past day cannot be changed except to complete it", () => { fails(() => run("2026-12-09", "skip"), /today or a later day/); });
test("bad input gives a readable message and the original plan is untouched", () => {
  const p = plan(), before = JSON.stringify(p);
  fails(() => changeDay(p, { date: "2026-12-10", action: "erase", ...base }), /not available/);
  fails(() => changeDay(p, { date: "tomorrow", action: "skip", ...base }), /could not be read/);
  fails(() => changeDay(p, { date: "2026-12-30", action: "skip", ...base }), /not in your plan/);
  fails(() => changeDay(null, { date: "2026-12-10", action: "skip", ...base }), /no plan yet/);
  changeDay(p, { date: "2026-12-10", action: "shorten", ...base }); assert.equal(JSON.stringify(p), before);
});
test("every change marks the plan as edited, and addDays crosses month ends", () => {
  assert.equal(run("2026-12-10", "skip").edited, true); assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});
