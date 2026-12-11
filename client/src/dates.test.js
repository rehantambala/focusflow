import assert from "node:assert/strict"; import { addDays, daysLeft, weekOf, dayName, examFlag, todayStr, longDay, weekdayWord } from "./dates.js";
assert.equal(todayStr(new Date(2026, 11, 9, 23, 59)), "2026-12-09"); assert.equal(todayStr(new Date(2026, 11, 10, 0, 1)), "2026-12-10");
assert.equal(addDays("2026-12-31", 1), "2027-01-01"); assert.equal(addDays("2026-03-01", -1), "2026-02-28");
assert.equal(daysLeft("2026-12-14T00:00:00.000Z", "2026-12-09"), 5); assert.equal(daysLeft("2026-12-14", "2026-12-14"), 0); assert.equal(daysLeft("2026-12-14", "2026-12-16"), -2); assert.equal(daysLeft(null), null);
assert.deepEqual(weekOf("2026-12-09"), ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
assert.equal(weekOf("2026-12-13")[0], "2026-12-07"); assert.equal(weekOf("2026-12-07")[6], "2026-12-13");
assert.equal(dayName("2026-12-09"), "WED"); assert.equal(dayName("2026-12-13"), "SUN"); assert.equal(weekdayWord("2026-12-11"), "Friday"); assert.match(longDay("2026-12-09"), /^Wednesday,? 9 December$/);
assert.equal(examFlag(9), "Exam in 9 days"); assert.equal(examFlag(1), "Exam tomorrow"); assert.equal(examFlag(0), "Exam today"); assert.equal(examFlag(-1), null); assert.equal(examFlag(null), null);
console.log("date tests passed");
