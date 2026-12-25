// What the notebook keeps as the chosen answer: the place of an option that is there, or a short string. Nothing else.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs";
let app, person, call, stop; before(async () => { if (!skip) ({ app, person, call, stop } = await start("chosen", 27800 + (process.pid % 90))); }); after(() => stop?.());
const Q = (q, answer = 0, more = {}) => ({ topic: "Heat", q, options: ["a", "b", "c", "d"], answer, ...more }), MCQS = [Q("one"), Q("pick", [0, 2], { type: "msq" }), Q("num", 9.8, { type: "nat", options: undefined })];
test("each kind of answer is stored in its fixed form and shown as it was given", { skip }, async () => {
  const who = await person(), d = await app.Deck.create({ user: who.id, title: "N", status: "ready", cards: [], mcqs: MCQS }); for (const [i, chosen] of [[0, 3], [1, [1, 0]], [2, "5.5"]]) assert.equal((await call(who, "POST", "/answers", { attempt: "a", deck: d.id, i, chosen, level: 2 })).s, 200);
  const rows = await app.Mistake.find({ userId: who.id }).sort("questionId").lean(); assert.deepEqual(rows.map(x => x.chosenAnswer), [3, "0,1", "5.5"]);
  const shown = (await call(who, "GET", "/mistakes")).d.items.sort((a, b) => a.questionId.localeCompare(b.questionId)); assert.deepEqual(shown.map(x => x.chosenAnswer), [3, [0, 1], 5.5]);
  await app.Mistake.updateOne({ _id: rows[1]._id }, { $set: { chosenAnswer: "0,3" } }); assert.deepEqual((await call(who, "GET", "/mistakes")).d.items.find(x => x.type === "msq").chosenAnswer, [0, 3]);
});
test("an option that is not there, an object or a long text makes no entry", { skip }, async () => {
  const who = await person(), d = await app.Deck.create({ user: who.id, title: "N", status: "ready", cards: [], mcqs: MCQS }), row = (i, chosen, type = "mcq") => ({ topic: "Heat", deck: d.id, i, chosen, level: 2, right: false, kind: "mixed", type });
  await call(who, "POST", "/results", { attempt: "bad", topics: [], answers: [row(0, 4), row(0, 99), row(1, [0, 9], "msq"), row(0, { html: "<b>" }), row(2, "9".repeat(600), "nat")] }); assert.equal(await app.Mistake.countDocuments({ userId: who.id }), 0);
  assert.equal((await call(who, "POST", "/mistakes", { questionId: `${d.id}:0`, cause: "concept" })).s, 409); for (const [i, chosen] of [[0, 4], [0, "<img>"], [0, { a: 1 }], [1, [0, 9]], [2, "<b>5</b>"], [2, "9".repeat(600)]]) assert.equal((await call(who, "POST", "/answers", { attempt: "b", deck: d.id, i, chosen, level: 2 })).s, 400);
  const base = { userId: who.id, questionId: `${d.id}:0`, materialId: d.id, retryAt: new Date() }; for (const chosenAnswer of [{ a: 1 }, [1], 1.5, -1, "x".repeat(501), true]) await assert.rejects(app.Mistake.create({ ...base, chosenAnswer }), /chosenAnswer/); await app.Mistake.create({ ...base, chosenAnswer: "x".repeat(500) });
});
