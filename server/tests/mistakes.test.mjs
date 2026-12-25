import test from "node:test"; import assert from "node:assert/strict";
import { CAUSE_OF_TAG, CAUSES, afterAnswer, isDue, questionAt, readNote, readQuestionId, retryAt, weekStart } from "../study/mistakes.js";
import { studyDate, studyDayStart } from "../../shared/studyday.js";

const IN = { timezone: "Asia/Kolkata", rolloverHour: 4, stopHour: 21 }, at = s => +new Date(s), iso = d => new Date(d).toISOString();
test("a study day opens at the rollover hour on the learner's clock, also across a clock change", () => {
  assert.equal(iso(studyDayStart("2026-12-26", "Asia/Kolkata", 4)), "2026-12-25T22:30:00.000Z");
  assert.equal(iso(studyDayStart("2026-03-29", "Europe/London", 4)), "2026-03-29T03:00:00.000Z"); assert.equal(iso(studyDayStart("2026-03-28", "Europe/London", 4)), "2026-03-28T04:00:00.000Z");
  assert.equal(iso(studyDayStart("2026-11-01", "America/New_York", 0)), "2026-11-01T04:00:00.000Z");
  for (const zone of ["Asia/Kolkata", "America/Los_Angeles", "Pacific/Kiritimati"]) for (const h of [0, 4, 12]) { const t = studyDayStart("2026-07-01", zone, h); assert.equal(studyDate(t, zone, h), "2026-07-01"); assert.equal(studyDate(t - 1000, zone, h), "2026-06-30"); }
});
test("the first retry is the next study day, the second three study days on", () => {
  const noon = at("2026-12-25T06:30:00Z");
  assert.equal(iso(retryAt(0, noon, IN)), "2026-12-25T22:30:00.000Z"); assert.equal(iso(retryAt(1, noon, IN)), "2026-12-27T22:30:00.000Z");
  const night = at("2026-12-25T20:00:00Z"); // 01:30 on the 26th in India: still the study day of the 25th
  assert.equal(iso(retryAt(0, night, IN)), "2026-12-25T22:30:00.000Z");
  assert.equal(iso(retryAt(0, noon, { ...IN, rolloverHour: 6 })), "2026-12-26T00:30:00.000Z", "the start of the study day comes from Settings");
});
test("right twice in a row clears an entry, and a wrong answer starts it again", () => {
  const now = at("2026-12-25T06:30:00Z"), one = afterAnswer({ correctStreak: 0 }, true, now, IN); assert.equal(one.correctStreak, 1); assert.equal(one.clearedAt, null);
  const two = afterAnswer(one, true, now, IN); assert.equal(two.correctStreak, 2); assert.equal(+two.clearedAt, now);
  const wrong = afterAnswer(one, false, now, IN); assert.deepEqual([wrong.correctStreak, wrong.clearedAt, iso(wrong.retryAt)], [0, null, "2026-12-25T22:30:00.000Z"]);
});
test("nothing is due before its day, after the stop time, or once cleared", () => {
  const e = { retryAt: new Date("2026-12-25T22:30:00Z"), clearedAt: null };
  assert.equal(isDue(e, at("2026-12-25T12:00:00Z"), IN), false); assert.equal(isDue(e, at("2026-12-26T06:00:00Z"), IN), true);
  assert.equal(isDue(e, at("2026-12-26T16:00:00Z"), IN), false, "21:30 in India"); assert.equal(isDue(e, at("2026-12-26T16:00:00Z"), { ...IN, stopHour: 23 }), true, "a later stop time");
  assert.equal(isDue({ ...e, clearedAt: new Date() }, at("2026-12-26T06:00:00Z"), IN), false);
});
test("the week starts on Monday, when that study day opens", () => {
  assert.equal(iso(weekStart(at("2026-12-25T06:30:00Z"), IN)), "2026-12-20T22:30:00.000Z"); assert.equal(iso(weekStart(at("2026-12-20T20:00:00Z"), IN)), "2026-12-13T22:30:00.000Z", "Monday 01:30 is still Sunday's study day");
});
test("question ids, notes and tags are read strictly", () => {
  const d = "a".repeat(24); assert.deepEqual(readQuestionId(`${d}:7`), { deck: d, i: 7 });
  for (const bad of [undefined, null, 7, {}, "", d, `${d}:`, `${d}:-1`, `${d}:1.5`, `${d}:12345`, `x${d}:1`, { $ne: null }]) assert.equal(readQuestionId(bad), null);
  assert.equal(readNote(undefined), undefined); assert.equal(readNote("  a\n b\u0000 "), "a b"); assert.equal(readNote("x".repeat(200)).length, 200); assert.equal(readNote("x".repeat(201)), null); assert.equal(readNote({}), null); assert.equal(readNote(""), "");
  for (const c of Object.values(CAUSE_OF_TAG)) assert.ok(CAUSES.includes(c)); assert.equal(CAUSE_OF_TAG.guess, undefined);
});
test("a question is found by its words when its place has changed", () => {
  const list = [{ q: "one" }, { q: "two" }]; assert.equal(questionAt(list, 1, "two"), 1); assert.equal(questionAt(list, 0, "two"), 1); assert.equal(questionAt(list, 0, "gone"), null); assert.equal(questionAt(undefined, 0, "one"), null);
});
