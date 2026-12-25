import test from "node:test"; import assert from "node:assert/strict";
import { figures, goalOf, modeOf, rebuildBody, verdict } from "../src/lib/planform.js";

const form = { syllabus: "none", mode: "exam", at: "", amount: "", unit: "days", hoursPerDay: "3", hoursPerTopic: "2.5" };

test("the form sends only the deadline that was chosen", () => {
  assert.deepEqual(rebuildBody(form), { syllabus: "none", hoursPerDay: 3, hoursPerTopic: 2.5 });
  assert.deepEqual(rebuildBody({ ...form, mode: "within", amount: "6", unit: "hours" }).within, { value: 6, unit: "hours" });
  assert.deepEqual(rebuildBody({ ...form, mode: "within", amount: "14", unit: "days" }).within, { value: 14, unit: "days" });
  assert.equal(rebuildBody({ ...form, mode: "at", at: "2027-01-20T09:00" }).at, new Date("2027-01-20T09:00").toISOString());
  assert.throws(() => rebuildBody({ ...form, mode: "at" }), /date and time/);
  assert.throws(() => rebuildBody({ ...form, mode: "within" }), /how many/);
  assert.equal(modeOf({ within: { value: 2, unit: "days" } }), "within"); assert.equal(modeOf({ at: "x" }), "at"); assert.equal(modeOf({}), "exam");
});

test("a saved goal is shown again as it was entered", () => {
  assert.deepEqual(goalOf({ within: { value: 6, unit: "hours" } }), { amount: 6, unit: "hours" });
  assert.deepEqual(goalOf({ within: { value: 14, unit: "days" } }), { amount: 14, unit: "days" });
  assert.deepEqual(goalOf({ within: null }), { amount: "", unit: "days" });
});

test("a shortfall is stated, never hidden", () => {
  const f = { hoursNeeded: 30, hoursAvailable: 12, shortfallHours: 18, topics: 10, deferred: [{}, {}] };
  assert.match(verdict(f), /18 hours short, and 2 of 10 topics are left out/);
  assert.deepEqual(figures(f).map(x => x[1]), [30, 12, 18]);
  assert.match(verdict({ ...f, shortfallHours: 0, deferred: [] }), /all 10 topics/);
});
