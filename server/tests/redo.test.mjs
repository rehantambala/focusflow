// A redo from the mistake notebook is marked on the server, from the answer that was chosen, and only when the entry is due. Real routes and a temporary MongoDB.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs";
let app, person, call, stop; before(async () => { if (!skip) ({ app, person, call, stop } = await start("redo", 27700 + (process.pid % 90))); }); after(() => stop?.());
const Q = (q, answer = 0, more = {}) => ({ topic: "Heat", q, options: ["a", "b", "c", "d"], answer, ...more });
const due = id => app.Mistake.updateOne({ _id: id }, { $set: { retryAt: new Date(Date.now() - 1000) } }), kept = id => app.Mistake.findById(id).lean();
const entry = async (m = Q("one"), wrong = 3) => { const who = await person(), d = await app.Deck.create({ user: who.id, title: "N", status: "ready", cards: [], mcqs: [m, Q("other")] });
  assert.deepEqual((await call(who, "POST", "/answers", { attempt: "first", deck: d.id, i: 0, chosen: wrong, level: 3 })).d, { right: false }); const e = await app.Mistake.findOne({ userId: who.id }).lean(), id = String(e._id);
  return { who, d, id, go: (chosen, k, more) => call(who, "POST", `/mistakes/${id}/attempt`, { chosen, id: k, ...more }) }; };

test("a forged result, a blank answer and an unknown field change nothing", { skip }, async () => {
  const { who, id, go } = await entry(); await due(id); const was = JSON.stringify(await kept(id)), url = `/mistakes/${id}/attempt`;
  for (const body of [{ correct: true, id: "x1" }, { correct: true, chosen: 3, id: "x1" }, { chosen: 0, id: "x1", right: true }, { chosen: 0, id: "x1", correctStreak: 2 }, { id: "x1" }, { chosen: null, id: "x1" }, { chosen: -1, id: "x1" }, { chosen: 4, id: "x1" }, { chosen: "0", id: "x1" }, { chosen: 0.5, id: "x1" }, { chosen: [0], id: "x1" }, { chosen: { $gt: 0 }, id: "x1" }, { chosen: 0 }, { chosen: 0, id: "a:1" }, { chosen: 0, id: "a".repeat(81) }]) assert.equal((await call(who, "POST", url, body)).s, 400, JSON.stringify(body));
  assert.equal(JSON.stringify(await kept(id)), was); assert.equal((await go(0, "x1")).s, 200);
});
test("a wrong answer keeps the entry; two right answers in a row, each when due, clear it; a repeat counts once", { skip }, async () => {
  const { id, go } = await entry(); await due(id); const one = (await go(0, "t1")).d; assert.deepEqual([one.right, one.mistake.correctStreak, one.mistake.clearedAt], [true, 1, null]);
  const again = (await go(0, "t1")).d; assert.deepEqual([again.repeat, again.mistake.correctStreak], [true, 1], "a double click");
  await due(id); const bad = (await go(2, "t2")).d; assert.deepEqual([bad.right, bad.mistake.correctStreak, bad.mistake.chosenAnswer], [false, 0, 2]); assert.ok(Date.parse(bad.mistake.retryAt) > Date.now(), "and it comes back later");
  for (const k of ["t3", "t4"]) { await due(id); assert.equal((await go(0, k)).d.right, true); } assert.ok((await kept(id)).clearedAt);
});
test("an entry that is not yet due, or is cleared, is refused and stays as it is", { skip }, async () => {
  const { id, go } = await entry(), was = JSON.stringify(await kept(id)); for (const c of [0, 2]) { const r = await go(c, "e" + c); assert.deepEqual([r.s, r.d.code], [409, "early"]); assert.match(r.d.error, /not due/); } assert.equal(JSON.stringify(await kept(id)), was);
  await due(id); assert.equal((await go(0, "a1")).s, 200); assert.equal((await go(0, "a2")).s, 409, "the second right answer waits for its day"); assert.equal((await kept(id)).correctStreak, 1);
  await due(id); await go(0, "a3"); const cleared = JSON.stringify(await kept(id)); assert.equal((await go(0, "a4")).s, 409); assert.equal(JSON.stringify(await kept(id)), cleared);
});
test("several choices and a number are marked with the same rule as a first answer", { skip }, async () => {
  const several = await entry(Q("pick", [0, 2], { type: "msq" }), [0, 1]); await due(several.id); assert.equal((await several.go([], "m0")).s, 400); assert.equal((await several.go([0, 9], "m0")).s, 400); assert.equal((await several.go([2, 0], "m1")).d.right, true); await due(several.id); assert.equal((await several.go([0], "m2")).d.right, false);
  const number = await entry(Q("num", 9.8, { type: "nat", options: undefined }), 5); await due(number.id); assert.equal((await number.go("", "n0")).s, 400); assert.equal((await number.go("x", "n0")).s, 400); assert.equal((await number.go(9.8, "n1")).d.right, true);
});
test("a question that is gone, or belongs to another account, is not found", { skip }, async () => {
  const { who, d, id, go } = await entry(), other = await person(); await due(id); assert.equal((await call(other, "POST", `/mistakes/${id}/attempt`, { chosen: 0, id: "o1" })).s, 404); assert.equal((await call(null, "POST", `/mistakes/${id}/attempt`, { chosen: 0, id: "o1" })).s, 401);
  await app.Deck.updateOne({ _id: d.id }, { $set: { mcqs: [Q("new"), Q("one", 1)] } }); assert.equal((await go(1, "q1")).d.right, true, "a question that moved is marked with its own key");
  await app.Deck.updateOne({ _id: d.id }, { $set: { mcqs: [Q("new")] } }); await due(id); assert.equal((await go(0, "q2")).s, 404); assert.ok(who);
});
