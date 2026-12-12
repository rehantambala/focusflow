// The planner's routes, with the database replaced by stand-ins.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
const UID = "a".repeat(24), DAY = 864e5;
let base, server, me, User, Deck, Result, issue, token;
const q = v => ({ select() { return this; }, lean: () => Promise.resolve(v), then: (ok, no) => Promise.resolve(v).then(ok, no) });
before(async () => {
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4) });
  const app = await import("../index.js"); ({ server, User, Deck, Result, issue } = app);
  const mongoose = (await import("mongoose")).default; Object.defineProperty(mongoose.connection, "readyState", { get: () => 1 });
  User.findById = () => q(me); Deck.find = () => q([]); Result.find = () => q([]);
  token = issue({ cookie() {} }, { id: UID, tokenVersion: 0 }).token;
  await new Promise(r => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => new Promise(r => server.close(r)));
const fresh = more => (me = { _id: UID, tokenVersion: 0, exam: "JEE", timezone: "Asia/Kolkata", examDate: new Date(Date.now() + 40 * DAY), save: async () => {}, ...more });
const call = async (method, path, body) => { const r = await fetch(base + path, { method, headers: { authorization: "Bearer " + token, ...(body && { "content-type": "application/json" }) }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json() }; };

test("rebuild from the exam date plans the syllabus and stores the plan", async () => {
  fresh(); const r = await call("POST", "/plan/rebuild", {});
  assert.equal(r.s, 200); assert.equal(r.d.feasibility.topics, 54); assert.ok(r.d.days.length >= 39); assert.equal(me.plan.source, "planner");
});

test("a 6-hour goal works without an exam date", async () => {
  fresh({ examDate: undefined }); const r = await call("POST", "/plan/rebuild", { within: { value: 6, unit: "hours" }, selfRatings: { "jee-math-01": 3 } });
  assert.equal(r.s, 200); assert.equal(r.d.feasibility.hoursAvailable, 6); assert.ok(r.d.feasibility.shortfallHours > 100); assert.equal(r.d.feasibility.deferred[0].id, "jee-math-01");
  const again = await call("GET", "/plan/feasibility"); assert.equal(again.s, 200); assert.ok(again.d.hoursAvailable <= 6 && again.d.hoursAvailable > 5.9);
});

test("bad input is refused with a message", async () => {
  fresh();
  for (const body of [{ syllabus: "../../package" }, { hoursPerDay: 30 }, { within: { value: -1, unit: "hours" } }, { selfRatings: { a: 7 } }, { selfRatings: [1] }]) assert.equal((await call("POST", "/plan/rebuild", body)).s, 400, JSON.stringify(body));
  fresh({ examDate: undefined }); assert.equal((await call("GET", "/plan/feasibility")).s, 400);
  fresh({ exam: "NEET" }); assert.match((await call("POST", "/plan/rebuild", {})).d.error, /study material/);
});

test("a day that was missed is planned again, not carried over", async () => {
  fresh(); await call("POST", "/plan/rebuild", {});
  const yesterday = new Date(Date.now() - DAY).toISOString().slice(0, 10); me.plan.builtOn = yesterday; me.plan.days = [{ date: yesterday, minutes: 180, tasks: me.plan.days[0].tasks }];
  const r = await call("GET", "/today"); assert.equal(r.s, 200); assert.ok(r.d.day.minutes <= 180); assert.ok(me.plan.days.every(d => d.date > yesterday)); assert.equal(me.plan.builtOn > yesterday, true);
});

test("completed days count as studied when the plan is made again", async () => {
  fresh(); await call("POST", "/plan/rebuild", {});
  const yesterday = new Date(Date.now() - DAY).toISOString().slice(0, 10), tasks = me.plan.days[0].tasks; me.plan.builtOn = yesterday; me.plan.days = [{ date: yesterday, status: "done", tasks }];
  await call("GET", "/plan"); assert.deepEqual(me.plan.input.studied, tasks.map(t => [t.topicId, t.minutes]));
});
