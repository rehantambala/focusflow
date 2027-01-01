// The planner's routes, with the database replaced by stand-ins.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { standInAnswers, standInCounters } from "./counters.mjs";
const UID = "a".repeat(24), DAY = 864e5;
let base, server, me, User, Deck, Attempt, issue, token;
const q = v => ({ select() { return this; }, lean: () => Promise.resolve(v), then: (ok, no) => Promise.resolve(v).then(ok, no) });
before(async () => {
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4) });
  const app = await import("../index.js"); ({ server, User, Deck, Attempt, issue } = app);
  const mongoose = (await import("mongoose")).default; Object.defineProperty(mongoose.connection, "readyState", { get: () => 1 });
  standInCounters(app.Allowance); User.findById = () => q(me); Deck.find = () => q([]); Attempt.find = () => q([]); app.Mistake.countDocuments = async () => 0; standInAnswers(Attempt, app.Result);
  token = issue({ cookie() {} }, { id: UID, tokenVersion: 0 }).token;
  await new Promise(r => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => new Promise(r => server.close(r)));
const ahead = new Date().getUTCHours() - 12, NOON = `Etc/GMT${ahead < 0 ? "" : "+"}${ahead}`; // a zone where it is about noon: after the stop time Today offers nothing
const fresh = more => (me = { _id: UID, tokenVersion: 0, exam: "JEE", timezone: NOON, examDate: new Date(Date.now() + 40 * DAY), save: async () => {}, ...more });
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

test("Settings reads and saves choices and chapter ratings", async () => {
  fresh(); const first = (await call("GET", "/plan/settings")).d;
  assert.deepEqual([first.syllabus, first.hoursPerDay, first.hoursPerTopic], ["jee_main.2027", 3, 3]); assert.equal(first.syllabuses.length, 2);
  assert.equal((await call("PUT", "/plan/ratings", { ratings: { "jee-math-01": 3 } })).s, 200); assert.equal((await call("PUT", "/plan/ratings", { ratings: { "jee-math-02": 1 } })).s, 200);
  assert.deepEqual((await call("GET", "/plan/settings")).d.ratings, { "jee-math-01": 3, "jee-math-02": 1 }, "ratings are added to, not replaced");
  assert.equal((await call("PUT", "/plan/ratings", { ratings: { x: 4 } })).s, 400); assert.equal((await call("PUT", "/plan/ratings", {})).s, 400);
  const units = (await call("GET", "/syllabus/jee_main.2027")).d; assert.equal(units.units.length, 54); assert.equal(units.units[0].title, "Sets, relations and functions");
});

test("an exam date and time, editable estimates and no syllabus all work", async () => {
  fresh(); const at = new Date(Date.now() + 10 * DAY).toISOString(), r = await call("POST", "/plan/rebuild", { at, hoursPerDay: 2, hoursPerTopic: 1, syllabus: "gate_cs.2027" });
  assert.equal(r.s, 200); assert.equal(r.d.feasibility.hoursNeeded, 14); assert.equal(r.d.feasibility.hoursAvailable <= 20, true); assert.equal(r.d.days[0].tasks[0].topic, "Verbal aptitude");
  assert.equal((await call("POST", "/plan/rebuild", { at: "2020-01-01T00:00:00Z" })).s, 400);
  Deck.find = () => q([{ cards: [{ topic: "Optics" }, { topic: "Waves" }] }]);
  const own = await call("POST", "/plan/rebuild", { syllabus: "none" }); Deck.find = () => q([]); assert.equal(own.d.feasibility.topics, 2);
});

test("today gives one session and the report, with nothing about missed days", async () => {
  fresh(); await call("POST", "/plan/rebuild", {}); const r = await call("GET", "/today");
  assert.equal(r.d.source, "planner"); assert.ok(r.d.day.tasks.length > 0); assert.ok(r.d.feasibility.deferred.every(d => d.reason && d.topic)); assert.doesNotMatch(JSON.stringify(r.d), /missed|overdue/i);
});

test("the agents are asked about the computed days only, and an answer that cannot be used changes nothing", async () => {
  const { AgentCall } = await import("../index.js"), real = globalThis.fetch, sent = [];
  AgentCall.findOne = () => ({ sort() { return this; }, lean: async () => null }); AgentCall.find = () => q([]); AgentCall.create = async () => ({}); AgentCall.updateMany = async () => ({});
  globalThis.fetch = async (url, o) => { if (!String(url).endsWith("/explain-plan")) return real(url, o); sent.push(JSON.parse(o.body));
    return new Response(JSON.stringify({ found: [{ id: "t1", reason: "word ".repeat(26) }], order: [] }), { status: 200 }); };
  const count = Attempt.aggregate; Attempt.aggregate = async () => [{ topic: "Kinetics", right: false, certainty: 3, n: 4, weight: 4 }];
  try {
    fresh(); assert.equal((await call("POST", "/plan/explain", {})).s, 400);
    await call("POST", "/plan/rebuild", {}); const before = JSON.stringify(me.plan);
    const r = await call("POST", "/plan/explain", {});
    assert.equal(r.s, 502); assert.match(r.d.error, /could not be used\.$/);
    assert.ok(sent[0].days.length <= 7 && sent[0].days.length > 0); assert.equal(JSON.stringify(me.plan), before);
  } finally { globalThis.fetch = real; Attempt.aggregate = count; }
});

test("the day the first plan began is kept while the plan itself is made again each day", async () => {
  fresh(); await call("POST", "/plan/rebuild", {}); const start = new Date(Date.now() - 9 * DAY).toISOString().slice(0, 10);
  me.planStart = undefined; me.plan.builtOn = start; me.plan.days = [{ date: start, minutes: 60, tasks: me.plan.days[0].tasks }];
  await call("GET", "/today"); assert.ok(me.plan.days[0].date > start, "the plan now begins today"); assert.equal(me.planStart, start);
  const r = await call("GET", "/me"); assert.equal(r.s, 200); assert.equal(r.d.user.planStart, start);
  for (const k of ["hash", "tokenVersion", "plan", "_id"]) assert.equal(k in r.d.user, false, k);
});

test("no plan means no start date, and a first plan sets it", async () => {
  fresh(); assert.equal((await call("GET", "/me")).d.user.planStart, null);
  const u = new User({ email: "qa-start@example.com", plan: { days: [{ date: "2026-12-01" }, { date: "2026-12-02" }] } }); await u.validate(); assert.equal(u.planStart, "2026-12-01");
  u.plan = { days: [{ date: "2026-12-09" }] }; await u.validate(); assert.equal(u.planStart, "2026-12-01", "a later plan does not move it");
  u.planStart = "yesterday"; await assert.rejects(u.validate(), /planStart/);
});
