// The mistake notebook against the real routes and a temporary MongoDB: who may write to it, what may be written, and what is removed with a file or an account.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process"; import { mkdtemp, rm } from "node:fs/promises"; import { tmpdir } from "node:os"; import { join } from "node:path";

const skip = spawnSync("mongod", ["--version"]).status === 0 ? false : "mongod is not installed", PORT = 26200 + (process.pid % 90);
let app, mongoose, mongod, dir, base;
before(async () => {
  if (skip) return;
  dir = await mkdtemp(join(tmpdir(), "ff-note-")); mongod = spawn("mongod", ["--dbpath", dir, "--port", String(PORT), "--bind_ip", "127.0.0.1", "--quiet"], { stdio: "ignore" });
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4), UPLOAD_DIR: join(dir, "up"), S3_BUCKET: "", AGENTS_URL: "http://127.0.0.1:9" });
  app = await import("../index.js"); mongoose = (await import("mongoose")).default;
  await mongoose.connect(`mongodb://127.0.0.1:${PORT}/notebook`, { serverSelectionTimeoutMS: 20000 }); await app.Mistake.init();
  await new Promise(r => app.server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${app.server.address().port}/api`;
});
after(async () => { if (skip) return; await new Promise(r => app.server.close(r)); await mongoose.disconnect(); await new Promise(r => { mongod.once("exit", r); mongod.kill("SIGTERM"); }); await rm(dir, { recursive: true, force: true }); });

const ahead = new Date().getUTCHours() - 12, NOON = `Etc/GMT${ahead < 0 ? "" : "+"}${ahead}`; // where it is now about noon, so that the stop time never interferes
let n = 0;
const person = async () => { const u = await app.User.create({ email: `note${++n}@example.com`, exam: "Other", timezone: NOON }); return { id: u.id, token: app.issue({ cookie() {} }, u).token }; };
const call = async (who, method, path, body) => { const r = await fetch(base + path, { method, headers: { ...(who && { authorization: "Bearer " + who.token }), ...(body && { "content-type": "application/json" }) }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json().catch(() => null) }; };
const Q = (q, answer = 0, topic = "Heat", more = {}) => ({ topic, q, options: ["a", "b", "c", "d"], answer, explanation: "e", ...more });
const deckOf = (who, mcqs = [Q("one"), Q("two", 1, "Waves"), Q("three", 2)]) => app.Deck.create({ user: who.id, title: "Notes", status: "ready", mcqs, cards: [] });
const row = (d, i, chosen, more = {}) => ({ topic: d.mcqs[i].topic, deck: d.id, i, chosen, level: 3, right: false, kind: "mixed", type: d.mcqs[i].type || "mcq", ...more });
const answer = (who, attempt, ...answers) => call(who, "POST", "/results", { attempt, topics: [{ topic: "Heat", correct: 0, total: answers.length }], answers });
const due = id => app.Mistake.updateOne({ _id: id }, { $set: { retryAt: new Date(Date.now() - 1000) } }); // its day has come
const wrongOne = async () => { const who = await person(), d = await deckOf(who); await answer(who, "s1", row(d, 0, 3)); const id = (await call(who, "GET", "/mistakes")).d.items[0].id; return { who, d, id, questionId: `${d.id}:0` }; };

test("a wrong answer enters the notebook with what the server holds, and a right or blank one does not", { skip }, async () => {
  const who = await person(), d = await deckOf(who);
  // The browser says all are wrong and gives a false topic; the key decides.
  await answer(who, "s1", row(d, 0, 3, { errorType: "misread" }), row(d, 1, 1), row(d, 2, -1), { ...row(d, 2, 0), topic: "Poetry", right: true });
  const { d: got } = await call(who, "GET", "/mistakes"); assert.equal(got.items.length, 2);
  const one = got.items.find(x => x.question === "one"), three = got.items.find(x => x.question === "three");
  assert.deepEqual([one.chosenAnswer, one.certainty, one.cause, one.answer, one.correctStreak], [3, 3, "misread", 0, 0]); assert.deepEqual([three.topic, three.cause], ["Heat", null], "the topic is the question's own");
  assert.deepEqual(got.counts, { total: 2, open: 2, due: 0, clearedThisWeek: 0, byCause: { concept: 0, formula: 0, careless: 0, misread: 1 } });
  assert.ok(Date.parse(one.retryAt) > Date.now() && Date.parse(one.retryAt) < Date.now() + 864e5, "it is back on the next study day");
});
test("POST /mistakes takes only the cause and the note from the body, and refuses a question that was not answered wrongly", { skip }, async () => {
  const { who, d, questionId } = await wrongOne();
  const r = await call(who, "POST", "/mistakes", { questionId, cause: "concept", note: "  Speed is not\n acceleration. ", topic: "Poetry", chosenAnswer: 1, certainty: 1, correctStreak: 2, userId: "x" });
  assert.equal(r.s, 200); assert.deepEqual([r.d.mistake.cause, r.d.mistake.note, r.d.mistake.topic, r.d.mistake.chosenAnswer, r.d.mistake.certainty, r.d.mistake.correctStreak], ["concept", "Speed is not acceleration.", "Heat", 3, 3, 0]);
  assert.equal((await call(who, "POST", "/mistakes", { questionId })).d.mistake.cause, "concept", "no cause sent leaves the one given");
  assert.equal((await call(who, "POST", "/mistakes", { questionId: `${d.id}:1` })).s, 409, "never answered"); await answer(who, "s2", row(d, 1, 1)); assert.equal((await call(who, "POST", "/mistakes", { questionId: `${d.id}:1`, cause: "concept" })).s, 409, "answered rightly");
  assert.equal(await app.Mistake.countDocuments({ userId: who.id }), 1);
});
test("a value of the wrong kind, a long note or a cause outside the list is refused", { skip }, async () => {
  const { who, id, questionId } = await wrongOne();
  const bad = [{}, { questionId: 5 }, { questionId: { $ne: null } }, { questionId: "a:1" }, { questionId, cause: "bored" }, { questionId, cause: ["concept"] }, { questionId, cause: null }, { questionId, cause: "" }, { questionId, note: "x".repeat(201) }, { questionId, note: 5 }, { questionId, note: { a: 1 } }];
  for (const b of bad) assert.equal((await call(who, "POST", "/mistakes", b)).s, 400, JSON.stringify(b).slice(0, 80));
  assert.equal((await call(who, "POST", "/mistakes", { questionId, note: "x".repeat(200) })).s, 200);
  for (const chosen of [undefined, "true", -1, null, {}]) assert.equal((await call(who, "POST", `/mistakes/${id}/attempt`, { chosen, id: "k" })).s, 400, String(chosen));
  for (const q of ["cause=bored", "status=all", "cause=concept&cause=formula", "status[$ne]=open"]) assert.equal((await call(who, "GET", "/mistakes?" + q)).s, 400, q);
  await assert.rejects(app.Mistake.create({ userId: who.id, questionId: "q", materialId: "m", retryAt: new Date(), note: "x".repeat(201) })); await assert.rejects(app.Mistake.create({ userId: who.id, questionId: "q", materialId: "m", retryAt: new Date(), cause: "bored" }));
});
test("another account's entry, question and list are out of reach: 404, and nothing changes", { skip }, async () => {
  const a = await wrongOne(), b = await person(), was = JSON.stringify(await app.Mistake.findById(a.id).lean());
  assert.equal((await call(b, "POST", `/mistakes/${a.id}/attempt`, { chosen: 0, id: "k" })).s, 404); assert.equal((await call(b, "POST", "/mistakes", { questionId: a.questionId, cause: "concept" })).s, 404);
  assert.equal((await call(b, "GET", "/mistakes")).d.items.length, 0); assert.equal((await call(b, "GET", `/session?only=mistakes&mistake=${a.id}`)).d.mixed.length, 0);
  assert.equal((await call(b, "POST", "/mistakes/not-an-id/attempt", { chosen: 0, id: "k" })).s, 404); assert.equal((await call(b, "POST", `/mistakes/${"a".repeat(24)}/attempt`, { chosen: 0, id: "k" })).s, 404);
  assert.equal(JSON.stringify(await app.Mistake.findById(a.id).lean()), was);
  for (const [m, p] of [["GET", "/mistakes"], ["POST", "/mistakes"], ["POST", `/mistakes/${a.id}/attempt`], ["GET", "/mistakes/topics"]]) assert.equal((await call(null, m, p, m === "POST" ? {} : undefined)).s, 401, p);
});
test("right twice in a row clears an entry; a wrong answer starts it again; a repeat counts once", { skip }, async () => {
  const { who, d, id } = await wrongOne(), go = async (right, k) => { await due(id); return call(who, "POST", `/mistakes/${id}/attempt`, { chosen: right ? 0 : 1, id: k }); };
  const one = (await go(true, "t1")).d.mistake; assert.equal(one.correctStreak, 1); const days = (Date.parse(one.retryAt) - Date.now()) / 864e5; assert.ok(days > 2 && days < 3, "three study days on");
  assert.equal((await go(true, "t1")).d.mistake.correctStreak, 1, "a double click"); assert.equal((await go(false, "t2")).d.mistake.correctStreak, 0);
  await go(true, "t3"); const two = (await go(true, "t4")).d.mistake; assert.equal(two.correctStreak, 2); assert.ok(two.clearedAt);
  const list = async q => (await call(who, "GET", "/mistakes" + q)).d; assert.equal((await list("?status=open")).items.length, 0); assert.equal((await list("?status=cleared")).items.length, 1); assert.equal((await list("")).counts.clearedThisWeek, 1);
  await call(who, "POST", "/mistakes", { questionId: `${d.id}:0`, cause: "formula", note: "Ring" }); await answer(who, "s9", row(d, 0, 2)); // wrong again, much later
  const again = await list(""); assert.equal(again.items.length, 1, "one entry for one question"); assert.deepEqual([again.items[0].correctStreak, again.items[0].clearedAt, again.items[0].chosenAnswer, again.items[0].cause, again.items[0].note], [0, null, 2, "formula", "Ring"]);
});
test("the list is sorted by when each comes back, filtered by cause, and the redo session holds those questions", { skip }, async () => {
  const who = await person(), d = await deckOf(who, [Q("one"), Q("two"), Q("pick", [0, 2], "Heat", { type: "msq" }), Q("num", 9.8, "Heat", { type: "nat", options: undefined })]);
  await answer(who, "s1", row(d, 0, 3), row(d, 1, 3), row(d, 2, [0, 1]), row(d, 3, 5)); const all = (await call(who, "GET", "/mistakes")).d; assert.equal(all.items.length, 4);
  const first = all.items.find(x => x.question === "one"); await due(first.id); await call(who, "POST", `/mistakes/${first.id}/attempt`, { chosen: 0, id: "f1" }); await call(who, "POST", "/mistakes", { questionId: `${d.id}:1`, cause: "careless" });
  const now = (await call(who, "GET", "/mistakes?status=open")).d; assert.equal(now.items.at(-1).question, "one"); assert.deepEqual((await call(who, "GET", "/mistakes?cause=careless")).d.items.map(x => x.question), ["two"]);
  const s = (await call(who, "GET", "/session?only=mistakes")).d; assert.equal(s.mixed.length, 4); assert.equal(s.recall.length, 0); assert.ok(s.mixed.every(m => m.mistake && m.deck === d.id && m.answer !== undefined));
  const solo = (await call(who, "GET", `/session?only=mistakes&mistake=${first.id}`)).d; assert.deepEqual(solo.mixed.map(m => m.q), ["one"]);
  await app.Deck.updateOne({ _id: d.id }, { $set: { mcqs: [Q("two"), Q("new")] } }); // the file was read again: one question moved, the others are gone
  assert.deepEqual((await call(who, "GET", "/mistakes")).d.items.map(x => x.question), ["two"]); assert.equal((await call(who, "GET", "/session?only=mistakes")).d.mixed[0].i, 0);
});
test("deleting a material removes its entries only; deleting the account removes the rest; the export holds them", { skip }, async () => {
  const a = await wrongOne(), other = await wrongOne(), second = await deckOf(a.who); await answer(a.who, "s2", row(second, 0, 3)); assert.equal(await app.Mistake.countDocuments({ userId: a.who.id }), 2);
  const file = (await call(a.who, "GET", "/me/export")).d; assert.equal(file.mistakes.length, 2); assert.equal(file.mistakes[0].userId, undefined);
  assert.equal((await call(a.who, "DELETE", `/decks/${a.d.id}`)).s, 200); assert.deepEqual((await app.Mistake.find({ userId: a.who.id }).lean()).map(x => x.materialId), [second.id]);
  assert.equal((await call(a.who, "DELETE", "/me", {})).s, 200); assert.equal(await app.Mistake.countDocuments({ userId: a.who.id }), 0); assert.equal(await app.Mistake.countDocuments({ userId: other.who.id }), 1);
});
test("two requests for the same question at once make one entry", { skip }, async () => {
  const who = await person(), d = await deckOf(who); await app.Attempt.create({ user: who.id, attempt: "x", deck: d.id, qIndex: 0, topic: "Heat", chosen: 3, right: false, certainty: 2, kind: "mixed" });
  const both = await Promise.all([0, 1, 2, 3].map(() => call(who, "POST", "/mistakes", { questionId: `${d.id}:0` }))); assert.ok(both.every(x => x.s === 200), both.map(x => x.s).join()); assert.equal(await app.Mistake.countDocuments({ userId: who.id }), 1);
  const names = (await app.Mistake.collection.indexes()).map(i => JSON.stringify(i.key)); assert.ok(names.includes('{"userId":1,"clearedAt":1,"retryAt":1}') && names.includes('{"userId":1,"questionId":1}'));
});
test("one answer is marked here and kept at once; a repeat and the end of the session do not count it again", { skip }, async () => {
  const who = await person(), d = await deckOf(who, [Q("one"), Q("two", 1, "Waves"), Q("num", 9.8, "Heat", { type: "nat", options: undefined })]), give = (i, chosen, more) => call(who, "POST", "/answers", { attempt: "p1", deck: d.id, i, chosen, level: 3, right: true, topic: "Poetry", ...more });
  assert.deepEqual((await give(0, 3)).d, { right: false }); assert.deepEqual((await give(1, 1)).d, { right: true }); assert.deepEqual((await give(0, 0)).d, { right: false, repeat: true }, "the first answer stands");
  const named = await call(who, "POST", "/mistakes", { questionId: `${d.id}:0` }); assert.equal(named.s, 200); assert.deepEqual([named.d.mistake.cause, named.d.mistake.chosenAnswer, named.d.mistake.topic], [null, 3, "Heat"]);
  await call(who, "POST", "/mistakes", { questionId: `${d.id}:0`, cause: "formula", note: "Ring" });
  assert.equal((await answer(who, "p1", row(d, 0, 3, { errorType: "formula" }), row(d, 1, 1), row(d, 2, "5"))).s, 200);
  const kept = await app.Attempt.find({ user: who.id }).sort({ qIndex: 1 }).lean(); assert.deepEqual(kept.map(a => [a.qIndex, a.right, a.topic, a.errorType]), [[0, false, "Heat", "formula"], [1, true, "Waves", undefined], [2, false, "Heat", undefined]]);
  const list = (await call(who, "GET", "/mistakes")).d.items; assert.equal(list.length, 2); assert.equal(list.find(x => x.question === "one").note, "Ring", "the end of the session leaves the note and the cause");
});
test("a single answer is refused without a session, for another account's question, and when it is malformed", { skip }, async () => {
  const who = await person(), other = await person(), d = await deckOf(who), ok = { attempt: "p1", deck: d.id, i: 0, chosen: 3, level: 2 };
  assert.equal((await call(null, "POST", "/answers", ok)).s, 401); assert.equal((await call(other, "POST", "/answers", ok)).s, 404);
  for (const bad of [{ attempt: "" }, { attempt: { $ne: null } }, { deck: "x" }, { deck: { $ne: null } }, { i: -1 }, { i: "0" }, { i: 1.5 }, { level: 0 }, { level: "3" }, { chosen: null }, { chosen: 9 }, { chosen: "3" }, { chosen: { a: 1 } }]) assert.equal((await call(who, "POST", "/answers", { ...ok, ...bad })).s, 400, JSON.stringify(bad));
  assert.equal((await call(who, "POST", "/answers", { ...ok, i: 50 })).s, 404); assert.equal(await app.Attempt.countDocuments({ user: mongoose.trusted({ $in: [who.id, other.id] }) }), 0);
  const twice = await Promise.all([1, 2, 3].map(() => call(who, "POST", "/answers", ok))); assert.ok(twice.every(x => [200, 409].includes(x.s))); assert.equal(await app.Attempt.countDocuments({ user: who.id }), 1);
});
