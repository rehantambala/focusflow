// The week, the preferences and the ten-minute day against the real routes and a temporary MongoDB.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process"; import { mkdtemp, rm } from "node:fs/promises"; import { tmpdir } from "node:os"; import { join } from "node:path";

const skip = spawnSync("mongod", ["--version"]).status === 0 ? false : "mongod is not installed", PORT = 28100 + (process.pid % 90);
let app, mongoose, mongod, dir, base;
before(async () => {
  if (skip) return;
  dir = await mkdtemp(join(tmpdir(), "ff-week-")); mongod = spawn("mongod", ["--dbpath", dir, "--port", String(PORT), "--bind_ip", "127.0.0.1", "--quiet"], { stdio: "ignore" });
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4), UPLOAD_DIR: join(dir, "up"), S3_BUCKET: "", AGENTS_URL: "http://127.0.0.1:9" });
  app = await import("../index.js"); mongoose = (await import("mongoose")).default;
  await mongoose.connect(`mongodb://127.0.0.1:${PORT}/week`, { serverSelectionTimeoutMS: 20000 }); await app.Study.init();
  await new Promise(r => app.server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${app.server.address().port}/api`;
});
after(async () => { if (skip) return; await new Promise(r => app.server.close(r)); await mongoose.disconnect(); await new Promise(r => { mongod.once("exit", r); mongod.kill("SIGTERM"); }); await rm(dir, { recursive: true, force: true }); });

const ahead = new Date().getUTCHours() - 12, NOON = `Etc/GMT${ahead < 0 ? "" : "+"}${ahead}`; // where it is now about noon, so that the stop time never interferes
let n = 0;
const person = async () => { const u = await app.User.create({ email: `week${++n}@example.com`, exam: "Other", timezone: NOON }); return { id: u.id, token: app.issue({ cookie() {} }, u).token }; };
const call = async (who, method, path, body) => { const r = await fetch(base + path, { method, headers: { ...(who && { authorization: "Bearer " + who.token }), ...(body && { "content-type": "application/json" }) }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json().catch(() => null) }; };
const Q = (q, answer = 0, topic = "Heat") => ({ topic, q, options: ["a", "b", "c", "d"], answer, explanation: "e" });
const deckOf = (who, mcqs = [], cards = []) => app.Deck.create({ user: who.id, title: "Notes", status: "ready", mcqs, cards });
const row = (d, i, chosen, level = 3) => ({ topic: d.mcqs[i].topic, deck: d.id, i, chosen, level, right: chosen === d.mcqs[i].answer, kind: "mixed" });
const finish = (who, attempt, answers, more) => call(who, "POST", "/results", { attempt, topics: [{ topic: "Heat", correct: 1, total: answers.length }], answers, ...more });

test("the week counts what was finished, once, with the time it took and the last marks", { skip }, async () => {
  const who = await person(), other = await person(), d = await deckOf(who, [Q("one"), Q("two"), Q("three")]), empty = (await call(who, "GET", "/me/week")).d;
  assert.equal(empty.days.length, 7); assert.deepEqual([empty.studyDays, empty.restDay, empty.goalMinutes, empty.lastQuiz], [0, "none", 55, null]); assert.match(empty.days[0].date, /^\d{4}-\d{2}-\d{2}$/);
  await finish(who, "s1", [row(d, 0, 0), row(d, 1, 0, 2), row(d, 2, 3)], { elapsed: 630, userId: other.id }); await finish(who, "s1", [row(d, 0, 0)], { elapsed: 9000 }); await finish(who, "s2", [], { elapsed: "x" });
  const { d: w } = await call(who, "GET", "/me/week"), today = w.days.find(x => x.isToday); assert.deepEqual([today.state, today.tasks, today.minutes, w.studyDays], ["done", 2, 11, 1]); assert.deepEqual([w.lastQuiz.marks, w.lastQuiz.possible, w.lastQuiz.questions], [-1, 9, 3]);
  assert.equal((await call(other, "GET", "/me/week")).d.studyDays, 0, "another account's week is its own"); assert.equal((await call(who, "GET", `/me/week?userId=${other.id}`)).d.studyDays, 1);
  await app.Result.updateMany({ user: who.id }, { at: new Date(Date.now() - 9 * 864e5) }); await app.Study.updateMany({ userId: who.id }, { at: new Date(Date.now() - 9 * 864e5) }); assert.equal((await call(who, "GET", "/me/week")).d.studyDays, 0, "an earlier week is not counted");
});
test("a finished plan day counts, and an unfinished session does not", { skip }, async () => {
  const who = await person(), d = await deckOf(who, [Q("one")]); await call(who, "POST", "/answers", { attempt: "open", deck: d.id, i: 0, chosen: 2, level: 3 }); let w = (await call(who, "GET", "/me/week")).d; assert.deepEqual([w.studyDays, w.lastQuiz], [0, null]);
  await app.User.updateOne({ _id: who.id }, { plan: { days: [{ date: w.today, status: "done", tasks: [] }] } }); w = (await call(who, "GET", "/me/week")).d; assert.equal(w.studyDays, 1);
});
test("preferences: stored for the caller only, and refused when unknown, malformed or without a session", { skip }, async () => {
  const who = await person(), other = await person(); assert.equal((await call(null, "PATCH", "/me/preferences", { restDay: "sunday" })).s, 401); assert.equal((await call(null, "GET", "/me/week")).s, 401);
  const r = await call(who, "PATCH", "/me/preferences", { restDay: "sunday", dailyGoalMinutes: 90 }); assert.equal(r.s, 200); assert.deepEqual([r.d.preferences.restDay, r.d.preferences.dailyGoalMinutes], ["sunday", 90]); assert.deepEqual((({ restDay, goalMinutes }) => [restDay, goalMinutes])((await call(who, "GET", "/me/week")).d), ["sunday", 90]);
  for (const bad of [{ restDay: "friday" }, { restDay: { $ne: "none" } }, { dailyGoalMinutes: 31 }, { dailyGoalMinutes: "30" }, { restDay: "none", userId: other.id }, { "preferences.restDay": "none" }, {}]) assert.equal((await call(who, "PATCH", "/me/preferences", bad)).s, 400, JSON.stringify(bad));
  assert.equal((await call(who, "GET", "/me/week")).d.restDay, "sunday"); assert.equal((await call(other, "GET", "/me/week")).d.restDay, "none"); await assert.rejects(app.User.create({ email: "bad-pref@example.com", preferences: { restDay: "friday" } }));
});
test("the ten-minute day takes the mistakes that are due, then the cards, then one other question", { skip }, async () => {
  const who = await person(), d = await deckOf(who, ["one", "two", "three", "four"].map(x => Q(x)), Array.from({ length: 12 }, (_, i) => ({ topic: "Heat", q: `c${i}`, a: "a", due: new Date(Date.now() - 36e5) }))); await finish(who, "s1", [row(d, 0, 3), row(d, 1, 3)]);
  const early = (await call(who, "GET", "/session?only=short")).d; assert.deepEqual([early.mistakes.length, early.recall.length, early.mixed.length], [0, 10, 1], "a mistake made today is not due today");
  await app.Mistake.updateOne({ userId: who.id, questionId: `${d.id}:0` }, { retryAt: new Date(Date.now() - 1000) }); const s = (await call(who, "GET", "/session?only=short")).d;
  assert.deepEqual([s.mistakes.map(m => m.q), s.recall.length, s.mixed.length, s.minutes], [["one"], 7, 1, 10]); assert.ok(s.mistakes[0].mistake); assert.notEqual(s.mixed[0].q, "one");
});
test("the look back and the small step: listed choices only, for the caller only, one a day and one a week", { skip }, async () => {
  const who = await person(), other = await person(), d = await deckOf(who, [Q("one")]), post = (as, p, b) => call(as, "POST", p, b).then(r => r.s); assert.equal(await post(null, "/me/look-back", { worked: "start", change: "review" }), 401); assert.equal(await post(null, "/me/step", { step: "cards" }), 401);
  for (const bad of [{}, { worked: "start" }, { worked: "start", change: "a free sentence" }, { worked: { $ne: "" }, change: "review" }, { worked: ["start"], change: "review" }]) assert.equal(await post(who, "/me/look-back", bad), 400); for (const step of [undefined, "other", ["cards"], { $gt: "" }]) assert.equal(await post(who, "/me/step", { step }), 400);
  assert.equal(await post(who, "/me/look-back", { worked: "start", change: "review", userId: other.id }), 200); assert.equal(await post(who, "/me/look-back", { worked: "answer", change: "break" }), 200); assert.equal(await post(who, "/me/step", { step: "mixed" }), 200); await finish(who, "s1", [row(d, 0, 0)]);
  const w = (await call(who, "GET", "/me/week")).d; assert.deepEqual([w.lookBack.worked, w.lookBack.change, w.step.id, w.step.kept, w.step.of], ["answer", "break", "mixed", 1, 1]); assert.equal((await app.User.findById(who.id).lean()).lookBacks.length, 1);
  const o = (await call(other, "GET", "/me/week")).d; assert.deepEqual([o.lookBack, o.step], [null, null]); await app.User.updateOne({ _id: who.id }, { "step.week": "2020-01-06" }); assert.equal((await call(who, "GET", "/me/week")).d.step, null, "last week's step is asked for again");
  const pref = await call(who, "PATCH", "/me/preferences", { methods: { redSheet: false } }); assert.deepEqual([pref.d.preferences.methods.redSheet, pref.d.preferences.methods.notebook], [false, true]); assert.equal((await call(other, "PATCH", "/me/preferences", { methods: { redSheet: false, admin: true } })).s, 400); assert.equal((await call(who, "GET", "/me/export")).d.account.lookBacks.length, 1);
});
test("marks by session: the last eight, oldest first, as marks out of the most they could be", { skip }, async () => {
  const who = await person(), other = await person(), d = await deckOf(who, [Q("one"), Q("two")]); assert.equal((await call(null, "GET", "/progress/sessions")).s, 401); assert.deepEqual((await call(who, "GET", "/progress/sessions")).d, { sessions: [], week: { questions: 0, marks: 0 } });
  for (let i = 0; i < 10; i++) { await finish(who, `s${i}`, [row(d, 0, i % 2 ? 3 : 0), row(d, 1, 0, 1)]); await app.Result.updateMany({ user: who.id, attempt: `s${i}` }, { at: new Date(Date.now() - (10 - i) * 6e4) }); } await finish(who, "cards", []);
  const { d: got } = await call(who, "GET", "/progress/sessions"); assert.deepEqual(got.sessions.map(x => x.marks), [4, -5, 4, -5, 4, -5, 4, -5]); assert.ok(got.sessions.every(x => x.possible === 6) && got.sessions[0].at < got.sessions[7].at); assert.deepEqual(got.week, { questions: 20, marks: -5 });
  assert.equal((await call(other, "GET", `/progress/sessions?user=${who.id}`)).d.sessions.length, 0, "another account sees only its own");
});
test("the time studied is in the export and goes with the account", { skip }, async () => {
  const who = await person(), d = await deckOf(who, [Q("one")]); await finish(who, "s1", [row(d, 0, 0)], { elapsed: 60 }); assert.deepEqual((await call(who, "GET", "/me/export")).d.studyTimes.map(x => x.seconds), [60]);
  assert.equal((await call(who, "DELETE", "/me", {})).s, 200); assert.equal(await app.Study.countDocuments({ userId: who.id }), 0);
});
test("Today names the planned topics there is no material on, and the files there are", { skip }, async () => {
  const who = await person(), other = await person(), d = await app.Deck.create({ user: who.id, title: "N", status: "ready", cards: [{ topic: "Heat", q: "Q", a: "A", topicId: "unit-1" }], mcqs: [{ topic: "Light", q: "Q", options: ["a", "b"], answer: 0 }, { topic: "Hidden", q: "Q", options: ["a", "b"], answer: 0, hidden: true }] });
  const date = (await call(who, "GET", "/today")).d.view.studyDate, task = (topic, topicId) => ({ topic, topicId, kind: "cards", minutes: 20 }), plan = { source: "starter", days: [{ date, minutes: 100, tasks: [task("heat "), task("Named otherwise", "unit-1"), task("Light"), task("All topics"), task("Sound"), task("Hidden")] }] };
  for (const w of [who, other]) await app.User.updateOne({ _id: w.id }, { $set: { plan, examDate: new Date(Date.now() + 30 * 864e5) } }); let now = (await call(who, "GET", "/today")).d; assert.deepEqual([now.without, now.decks, now.day.tasks.length], [["Sound", "Hidden"], [d.id], 6], "the plan itself is whole");
  now = (await call(other, "GET", "/today")).d; assert.deepEqual([now.without.length, now.decks], [5, []], "another account's material does not count"); });
