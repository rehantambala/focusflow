import test from "node:test"; import assert from "node:assert/strict"; import { METHODS, prefsOf, readPreferences, shortDay, stepKept, weekView } from "../study/week.js";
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
test("methods, the reminder and the timer: named, typed and defaulted", () => {
  assert.deepEqual(readPreferences({ methods: { redSheet: false, focusTimer: true }, reminderTime: "07:05", reminderEnabled: true, focusTimerMinutes: 25 }).set, { "preferences.methods.redSheet": false, "preferences.methods.focusTimer": true, "preferences.reminderTime": "07:05", "preferences.reminderEnabled": true, "preferences.focusTimerMinutes": 25 });
  for (const bad of [{ methods: {} }, { methods: [] }, { methods: null }, { methods: { redSheet: 1 } }, { methods: { other: true } }, { methods: { redSheet: true, "x.y": true } }, { reminderTime: "7:05" }, { reminderTime: "24:00" }, { reminderTime: "10:00\n" }, { reminderTime: ["10:00"] }, { reminderEnabled: "true" }, { focusTimerMinutes: 10 }]) assert.ok(readPreferences(bad).error, JSON.stringify(bad));
  const p = prefsOf({}); assert.deepEqual(p.methods, METHODS); assert.equal(Object.keys(METHODS).length, 9); assert.deepEqual([p.reminderEnabled, p.reminderTime, p.focusTimerMinutes, p.restDay], [false, "18:00", 0, "none"]); assert.equal(prefsOf({ preferences: { methods: { redSheet: false } } }).methods.redSheet, false);
});
test("the small step is counted over the study days of the week only", () => {
  const who = me("none", { stopHour: 21 }), at = (d, h) => `2026-12-${d}T${h}:00:00Z`, logs = [{ at: at(21, "05"), seconds: 3600 }, { at: at(22, "05"), seconds: 600 }], view = weekView({ now: THU, me: who, logs }), attempts = [{ at: at(21, "05"), kind: "recall" }, { at: at(22, "05"), kind: "mixed" }, { at: at(22, "16"), kind: "mixed" }, { at: at(23, "05"), kind: "recall" }];
  const of = step => { const s = stepKept({ step, view, attempts, me: who }); return [s.kept, s.of]; }; assert.deepEqual([of("cards"), of("mixed"), of("goal"), of("stop")], [[1, 2], [1, 2], [1, 2], [1, 2]]); assert.deepEqual(stepKept({ step: "stop", view, attempts, me: who }).days, [true, false], "21:30 is after the stop time");
});
