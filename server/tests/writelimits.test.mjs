// Limits on the small writes of a study session, and on how many notebook entries and study times one account keeps. Real routes and a temporary MongoDB.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs";
Object.assign(process.env, { WRITES_PER_MINUTE: "12", MAX_MISTAKES: "3", MAX_STUDY_TIMES: "3" });
let app, person, call, stop; before(async () => { if (!skip) ({ app, person, call, stop } = await start("writes", 27400 + (process.pid % 90))); }); after(() => stop?.());
const Q = q => ({ topic: "Heat", q, options: ["a", "b", "c", "d"], answer: 0 }), deckOf = (who, n = 5) => app.Deck.create({ user: who.id, title: "N", status: "ready", cards: [{ topic: "Heat", q: "a", a: "b" }], mcqs: Array.from({ length: n }, (_, i) => Q("q" + i)) });
const wrong = (who, d, i, k = "s") => call(who, "POST", "/answers", { attempt: k, deck: d.id, i, chosen: 1, level: 2 });

test("each small write is limited by the minute for each account", { skip }, async () => {
  for (const [m, p] of [["PATCH", "/me/preferences"], ["POST", "/me/look-back"], ["POST", "/me/step"], ["POST", "/answers"], ["POST", "/mistakes"], ["POST", `/mistakes/${"a".repeat(24)}/attempt`]]) {
    const who = await person(), codes = []; for (let i = 0; i < 13; i++) codes.push(await call(who, m, p, { junk: 1 }));
    assert.ok(codes.slice(0, 12).every(x => x.s !== 429), p); assert.equal(codes[12].s, 429, p); assert.match(codes[12].d.error, /Too many changes/);
  }
  assert.equal((await call(await person(), "PATCH", "/me/preferences", { dailyGoalMinutes: 30 })).s, 200, "another account is not affected");
});
test("a full notebook refuses a new entry with 409, keeps the answer, and still changes the entries it has", { skip }, async () => {
  const who = await person(), d = await deckOf(who); for (let i = 0; i < 3; i++) assert.equal((await wrong(who, d, i)).s, 200);
  assert.equal(await app.Mistake.countDocuments({ userId: who.id }), 3); assert.deepEqual((await wrong(who, d, 3)).d, { right: false }); assert.equal(await app.Attempt.countDocuments({ user: who.id }), 4, "the answer itself is kept");
  assert.equal(await app.Mistake.countDocuments({ userId: who.id }), 3); const r = await call(who, "POST", "/mistakes", { questionId: `${d.id}:3`, cause: "concept" }); assert.equal(r.s, 409); assert.equal(r.d.code, "full"); assert.match(r.d.error, /mistake book is full.*3/);
  assert.equal((await call(who, "POST", "/mistakes", { questionId: `${d.id}:1`, cause: "concept" })).s, 200); assert.equal((await wrong(who, d, 1, "s2")).s, 200, "an old question answered wrongly again");
  assert.equal(await app.Mistake.countDocuments({ userId: who.id }), 3);
});
test("study times are held to their limit: the next session is refused with 409 and nothing of it is stored", { skip }, async () => {
  const who = await person(), send = k => call(who, "POST", "/results", { attempt: k, elapsed: 60, topics: [{ topic: "Heat", correct: 1, total: 1 }], answers: [] });
  for (const k of ["a", "b", "c"]) assert.equal((await send(k)).s, 200); const r = await send("d"); assert.deepEqual([r.s, r.d.code], [409, "full"]);
  assert.equal(await app.Study.countDocuments({ userId: who.id }), 3); assert.equal(await app.Result.countDocuments({ user: who.id }), 3); assert.equal((await send("a")).d.duplicate, true, "a repeat is still answered");
});
