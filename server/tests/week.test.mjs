import test from "node:test"; import assert from "node:assert/strict"; import { readPreferences, shortDay, weekView } from "../study/week.js";
const me = (restDay = "none", more) => ({ timezone: "Asia/Kolkata", rolloverHour: 4, preferences: { restDay }, ...more }), THU = Date.parse("2026-12-24T06:30:00Z"); // Thursday noon in India
const states = v => v.days.map(d => d.state).join(" ");
test("a week runs from Monday to Sunday on the learner's own clock", () => {
  const v = weekView({ now: THU, me: me() }); assert.deepEqual([v.days[0].date, v.days[6].date, v.today], ["2026-12-21", "2026-12-27", "2026-12-24"]); assert.equal(states(v), "none none none today next next next"); assert.deepEqual([v.studyDays, v.restDays, v.goalMinutes], [0, 0, 55]);
  assert.equal(weekView({ now: Date.parse("2026-12-27T22:00:00Z"), me: me() }).today, "2026-12-27", "03:30 on Monday is still Sunday's study day"); assert.equal(weekView({ now: Date.parse("2026-12-27T22:31:00Z"), me: me() }).days[0].date, "2026-12-28");
});
test("a day with something finished is done, and its minutes are added up", () => {
  const v = weekView({ now: THU, me: me("sunday"), logs: [{ at: "2026-12-21T05:00:00Z", seconds: 600 }, { at: "2026-12-21T07:00:00Z", seconds: 930 }, { at: "2026-12-22T21:00:00Z" }, { at: "2026-12-24T05:00:00Z", seconds: 60 }], finished: ["2026-12-23", "2026-12-30"] });
  assert.equal(states(v), "done done done done next next rest"); assert.deepEqual([v.days[0].minutes, v.days[0].tasks, v.days[1].tasks], [26, 2, 1], "02:30 on Wednesday belongs to Tuesday"); assert.equal(v.days[3].isToday, true); assert.deepEqual([v.studyDays, v.restDays], [4, 0], "a rest day to come is not counted");
});
test("the rest day is counted once it has come, and studying on it makes it a study day", () => {
  const sunday = Date.parse("2026-12-27T06:30:00Z"); assert.equal(weekView({ now: sunday, me: me("saturday") }).restDays, 1); const v = weekView({ now: sunday, me: me("sunday") }); assert.deepEqual([v.days[6].state, v.days[6].isToday, v.restDays], ["rest", true, 1]);
  assert.equal(weekView({ now: sunday, me: me("sunday"), logs: [{ at: sunday, seconds: 60 }] }).days[6].state, "done"); assert.equal(weekView({ now: THU, me: me("monday") }).restDay, "none");
});
test("preferences: only the listed names and values", () => {
  assert.deepEqual(readPreferences({ restDay: "sunday", dailyGoalMinutes: 30 }), { set: { "preferences.restDay": "sunday", "preferences.dailyGoalMinutes": 30 } });
  for (const bad of [undefined, null, [], {}, { restDay: "monday" }, { restDay: ["sunday"] }, { dailyGoalMinutes: "30" }, { dailyGoalMinutes: 45 }, { restDay: "sunday", exam: "GATE" }, { userId: "x" }, JSON.parse('{"__proto__":{"a":1}}'), { constructor: "none" }]) assert.ok(readPreferences(bad).error, JSON.stringify(bad));
});
test("the ten-minute day: due mistakes first, then cards, then one mixed question, in about ten minutes", () => {
  const q = n => Array.from({ length: n }, (_, i) => ({ deck: "d", i })), c = n => Array.from({ length: n }, (_, i) => ({ id: i })), size = d => [d.mistakes.length, d.recall.length, d.mixed.length], time = d => d.recall.length * .8 + (d.mistakes.length + d.mixed.length) * 2;
  const full = shortDay({ mistakes: q(9), cards: c(9), pool: q(20) }); assert.deepEqual(size(full), [4, 0, 1]); assert.equal(full.mixed[0].i, 4, "not a question that is already in it");
  assert.deepEqual(size(shortDay({ mistakes: q(2), cards: c(9), pool: q(20) })), [2, 5, 1]); assert.deepEqual(size(shortDay({ mistakes: [], cards: c(30), pool: q(1) })), [0, 10, 1]); assert.deepEqual(size(shortDay({ mistakes: [], cards: c(30), pool: [] })), [0, 12, 0]); assert.deepEqual(size(shortDay({ mistakes: [], cards: [], pool: [] })), [0, 0, 0]);
  for (let m = 0; m < 7; m++) for (let k = 0; k < 15; k++) assert.ok(time(shortDay({ mistakes: q(m), cards: c(k), pool: q(9) })) <= 10.001);
});
