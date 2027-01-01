// The study day on a fixed clock: the server runs in UTC, the learner is in India.
// The reported fault: at 01:45 on 13 December, Today showed "Exam tomorrow", "Tonight is for calm" and "9 PM Stop".
process.env.TZ = "UTC";
import test, { before, after, mock } from "node:test"; import assert from "node:assert/strict";
import { todayView, studyDate, nextChange } from "../../shared/studyday.js";

const IST = (h, m) => Date.UTC(2026, 11, 13, h, m) - 330 * 6e4; // 13 Dec 2026 at h:m in Asia/Kolkata
const TIMES = [[0, 30], [1, 45], [4, 0], [9, 0], [21, 0], [23, 59]];

test("the server's own zone is UTC here, and its date at 01:45 IST is still the 12th", () => {
  assert.equal(new Date(IST(1, 45)).getDate(), 12);
});

test("exam on 13 December: the calendar says 'Exam today' at every hour of the 13th", () => {
  const want = { "0:30": "late", "1:45": "late", "4:0": "examday", "9:0": "examday", "21:0": "late", "23:59": "late" };
  for (const zone of ["Asia/Kolkata", undefined]) for (const [h, m] of TIMES) {
    const v = todayView({ examDate: "2026-12-13", now: IST(h, m), timezone: zone });
    assert.equal(v.flag, "Exam today", `${h}:${m} ${zone}`); assert.equal(v.mode, want[`${h}:${m}`], `${h}:${m} ${zone}`);
    assert.equal(v.calendarDate, "2026-12-13"); assert.equal(v.studyDate, h < 4 ? "2026-12-12" : "2026-12-13");
  }
});

test("exam on 14 December: 'Exam tomorrow' all day, the calm evening only from 18:00 to the stop time", () => {
  const want = { "0:30": "late", "1:45": "late", "4:0": "normal", "9:0": "normal", "21:0": "late", "23:59": "late" };
  for (const zone of ["Asia/Kolkata", undefined]) for (const [h, m] of TIMES) {
    const v = todayView({ examDate: new Date("2026-12-14T00:00:00Z"), now: IST(h, m), timezone: zone });
    assert.equal(v.flag, "Exam tomorrow", `${h}:${m}`); assert.equal(v.mode, want[`${h}:${m}`], `${h}:${m}`);
    assert.equal(v.newTasks, want[`${h}:${m}`] === "normal");
  }
  assert.equal(todayView({ examDate: "2026-12-14", now: IST(18, 0) }).mode, "eve");
  assert.equal(todayView({ examDate: "2026-12-14", now: IST(17, 59) }).mode, "normal");
  assert.equal(todayView({ examDate: "2026-12-14", now: IST(20, 59) }).mode, "eve");
});

test("the reported moment no longer shows the calm evening", () => {
  for (const exam of ["2026-12-13", "2026-12-14"]) { const v = todayView({ examDate: exam, now: IST(1, 45), timezone: "Asia/Kolkata" });
    assert.equal(v.mode, "late"); assert.equal(v.newTasks, false); }
});

test("timed items are past, now or next", () => {
  const states = (h, m) => todayView({ examDate: "2026-12-14", now: IST(h, m) }).timeline.map(x => `${x.key}:${x.state}`).join(" ");
  assert.equal(states(17, 0), "review:next prepare:next stop:next");
  assert.equal(states(19, 0), "review:now prepare:next stop:next");
  assert.equal(states(20, 40), "review:past prepare:now stop:next");
  assert.equal(states(21, 0), "review:past prepare:past stop:now");
  assert.equal(todayView({ examDate: "2026-12-14", now: IST(18, 0) }).timeline.find(x => x.key === "stop").at, "21:00");
});

test("settings move the rollover and the stop time", () => {
  assert.equal(studyDate(IST(4, 30), "Asia/Kolkata", 6), "2026-12-12");
  assert.equal(studyDate(IST(4, 30), "Asia/Kolkata", 0), "2026-12-13");
  assert.equal(todayView({ examDate: "2026-12-20", now: IST(21, 30), stop: 22 }).mode, "normal");
  assert.equal(todayView({ examDate: "2026-12-20", now: IST(22, 0), stop: 22 }).mode, "late");
  assert.equal(todayView({ examDate: "2026-12-20", now: IST(4, 0), rollover: 99 }).rolloverAt, "04:00"); // out of range falls back
});

test("an unknown zone falls back to India; another zone gives its own date", () => {
  assert.equal(todayView({ now: IST(1, 45), timezone: "Mars/Olympus" }).calendarDate, "2026-12-13");
  assert.equal(todayView({ now: IST(1, 45), timezone: "Europe/London" }).calendarDate, "2026-12-12");
  assert.equal(todayView({ now: IST(1, 45) }).daysToExam, null);
  assert.equal(todayView({ examDate: "2026-12-12", now: IST(9, 0) }).mode, "passed");
});

test("the next change is the next boundary", () => {
  assert.equal(nextChange(IST(1, 45), "Asia/Kolkata"), 135 * 6e4); // to 04:00
  assert.equal(nextChange(IST(17, 0), "Asia/Kolkata"), 60 * 6e4); // to 18:00
  assert.equal(nextChange(IST(23, 59), "Asia/Kolkata"), 6e4); // to midnight
});

// The route, with the database replaced by stand-ins and the clock fixed.
const UID = "a".repeat(24); let base, server, me, token;
const q = v => ({ select() { return this; }, lean: () => Promise.resolve(v), then: (ok, no) => Promise.resolve(v).then(ok, no) });
before(async () => {
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4) });
  const app = await import("../index.js"); let User, Deck, issue; ({ server, User, Deck, issue } = app);
  const mongoose = (await import("mongoose")).default; Object.defineProperty(mongoose.connection, "readyState", { get: () => 1 });
  User.findById = () => q(me); Deck.find = () => q([]); app.Mistake.countDocuments = async () => 0;
  token = issue({ cookie() {} }, { id: UID, tokenVersion: 0 }).token;
  await new Promise(r => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => new Promise(r => server.close(r)));
const plan = { source: "planner", builtOn: "2026-12-13", days: ["2026-12-12", "2026-12-13"].map(date => ({ date, minutes: 60, tasks: [{ topic: `Topic of ${date}`, minutes: 60 }] })) };
const today = async (at, more = {}) => { me = { _id: UID, tokenVersion: 0, exam: "JEE", examDate: new Date("2026-12-14T00:00:00Z"), plan, save: async () => {}, ...more };
  mock.timers.enable({ apis: ["Date"], now: at }); try { return await (await fetch(base + "/today", { headers: { authorization: "Bearer " + token } })).json(); } finally { mock.timers.reset(); } };

test("GET /today on a UTC server for an IST learner", async () => {
  for (const tz of [{ timezone: "Asia/Kolkata" }, {}]) {
    let d = await today(IST(1, 45), tz); assert.equal(d.view.mode, "late"); assert.equal(d.day, null); assert.equal(d.view.studyDate, "2026-12-12"); assert.equal(d.view.flag, "Exam tomorrow");
    d = await today(IST(9, 0), tz); assert.equal(d.view.mode, "normal"); assert.equal(d.day.tasks[0].topic, "Topic of 2026-12-13");
    d = await today(IST(4, 0), tz); assert.equal(d.view.studyDate, "2026-12-13");
    d = await today(IST(23, 59), tz); assert.equal(d.view.mode, "late"); assert.equal(d.day, null);
  }
  const d = await today(IST(4, 30), { timezone: "Asia/Kolkata", rolloverHour: 6 }); assert.equal(d.view.studyDate, "2026-12-12"); assert.equal(d.view.mode, "late");
});
