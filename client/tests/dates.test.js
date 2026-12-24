import assert from "node:assert/strict"; import { addDays, daysLeft, weekOf, dayName, examFlag, todayStr, calendarToday, longDay, weekdayWord } from "../src/lib/dates.js";
// The learner's zone decides, not the device's: 01:45 in India on 13 December is 20:15 UTC on the 12th.
const at0145 = Date.UTC(2026, 11, 12, 20, 15), ist = { timezone: "Asia/Kolkata" };
assert.equal(calendarToday(at0145, ist), "2026-12-13"); assert.equal(calendarToday(at0145, {}), "2026-12-13"); assert.equal(calendarToday(at0145, { timezone: "Europe/London" }), "2026-12-12");
assert.equal(todayStr(at0145, ist), "2026-12-12"); assert.equal(todayStr(at0145, { ...ist, rolloverHour: 0 }), "2026-12-13"); assert.equal(todayStr(Date.UTC(2026, 11, 12, 22, 30), ist), "2026-12-13");
assert.equal(addDays("2026-12-31", 1), "2027-01-01"); assert.equal(addDays("2026-03-01", -1), "2026-02-28");
assert.equal(daysLeft("2026-12-14T00:00:00.000Z", "2026-12-09"), 5); assert.equal(daysLeft("2026-12-14", "2026-12-14"), 0); assert.equal(daysLeft("2026-12-14", "2026-12-16"), -2); assert.equal(daysLeft(null), null);
assert.deepEqual(weekOf("2026-12-09"), ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
assert.equal(weekOf("2026-12-13")[0], "2026-12-07"); assert.equal(weekOf("2026-12-07")[6], "2026-12-13");
assert.equal(dayName("2026-12-09"), "WED"); assert.equal(dayName("2026-12-13"), "SUN"); assert.equal(weekdayWord("2026-12-11"), "Friday"); assert.match(longDay("2026-12-09"), /^Wednesday,? 9 December$/);
assert.equal(examFlag(9), "Exam in 9 days"); assert.equal(examFlag(1), "Exam tomorrow"); assert.equal(examFlag(0), "Exam today"); assert.equal(examFlag(-1), null); assert.equal(examFlag(null), null);
console.log("date tests passed");
