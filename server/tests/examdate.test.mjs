// The exam date, or the goal in hours or days, sent to POST /api/plan/rebuild, with the database replaced by stand-ins.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { standInAnswers, standInCounters } from "./counters.mjs"; import { MAX_DAYS_AHEAD } from "../study/planner.js"; import { calendarDate, shiftDate } from "../../shared/studyday.js"; import { rebuildBody } from "../../client/src/lib/planform.js";
const ZONE = "Asia/Kolkata";
let base, server, me, issue, people = 0;
const q = v => ({ select() { return this; }, lean: () => Promise.resolve(v), then: (ok, no) => Promise.resolve(v).then(ok, no) });
before(async () => {
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4) });
  const app = await import("../index.js"); ({ server, issue } = app);
  const mongoose = (await import("mongoose")).default; Object.defineProperty(mongoose.connection, "readyState", { get: () => 1 });
  standInCounters(app.Allowance); app.User.findById = () => q(me); app.Deck.find = () => q([]); app.Attempt.find = () => q([]); standInAnswers(app.Attempt, app.Result);
  await new Promise(r => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => new Promise(r => server.close(r)));
// Each case is a different person, because one person may rebuild only so many times an hour.
const fresh = () => (me = { _id: (++people).toString(16).padStart(24, "0"), tokenVersion: 0, exam: "JEE", timezone: ZONE, save: async () => {} });
const call = async (method, path, body) => { const token = issue({ cookie() {} }, { id: me._id, tokenVersion: 0 }).token;
  const r = await fetch(base + path, { method, headers: { authorization: "Bearer " + token, ...(body && { "content-type": "application/json" }) }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json() }; };

test("the exam date is kept as a day, from yesterday to the planner's limit", async () => {
  const today = calendarDate(Date.now(), ZONE), rebuild = at => call("POST", "/plan/rebuild", { at });
  for (const n of [-1, 0, 1, MAX_DAYS_AHEAD]) { fresh(); const day = shiftDate(today, n), r = await rebuild(day);
    assert.equal(r.s, 200, `${n} days: ${r.d.error}`); assert.equal(me.planSettings.at, day); assert.equal(me.planSettings.deadline.at, `${day}T00:00:00.000Z`); assert.equal((await call("GET", "/plan/settings")).d.at, day); }
  // What the date picker sends is a moment; it is the learner's own calendar date that counts, and the time is not stored.
  fresh(); const day = shiftDate(today, 10);
  assert.equal((await rebuild(`${shiftDate(day, -1)}T20:30:00.000Z`)).s, 200); assert.equal(me.planSettings.at, day);
  const refused = [[shiftDate(today, -2), /no earlier than yesterday/], [shiftDate(today, MAX_DAYS_AHEAD + 1), /next five years/], ["9999-12-31", /next five years/], ["0001-01-01", /yesterday/],
    ...["soon", "", "2027-02-30", "2027-02-30T09:00:00Z", "+275760-09-13", "Jan 5 2027", 1830, 4e12, null, true, {}, { $gt: "" }, { at: today }, [], [today]].map(v => [v, /real day/])];
  for (const [at, why] of refused) for (const more of [{}, { within: { value: 6, unit: "hours" } }]) { fresh(); const r = await call("POST", "/plan/rebuild", { at, ...more });
    assert.equal(r.s, 400, JSON.stringify({ at, ...more })); assert.match(r.d.error, why, JSON.stringify(at)); assert.equal(me.planSettings, undefined, "nothing is stored"); }
});

test("a goal in hours or days, as the plan form sends it, gives a plan", async () => {
  const send = (amount, unit) => { fresh(); return call("POST", "/plan/rebuild", rebuildBody({ syllabus: "jee_main.2027", mode: "within", at: "", amount, unit, hoursPerDay: "3", hoursPerTopic: "3" })); };
  for (const [amount, unit] of [["6", "hours"], ["720", "hours"], ["14", "days"], [String(MAX_DAYS_AHEAD), "days"]]) { const r = await send(amount, unit);
    assert.equal(r.s, 200, `${amount} ${unit}: ${r.d.error}`); assert.ok(r.d.days.length > 0); assert.deepEqual((await call("GET", "/plan/settings")).d.within, { value: Number(amount), unit }); }
  for (const [amount, unit] of [["721", "hours"], [String(MAX_DAYS_AHEAD + 1), "days"]]) { const r = await send(amount, unit); assert.equal(r.s, 400); assert.match(r.d.error, /up to 720/); }
  for (const within of [{ hours: 6 }, { days: 14 }, { value: "6", unit: "hours" }]) { fresh(); assert.equal((await call("POST", "/plan/rebuild", { within })).s, 400, JSON.stringify(within)); }
});
