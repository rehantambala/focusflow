// The id of a session is chosen by the browser, so its form is fixed and the number in a day is limited. Real routes and a temporary MongoDB.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs";
process.env.ATTEMPTS_PER_DAY = "4"; let app, person, call, stop; before(async () => { if (!skip) ({ app, person, call, stop } = await start("attempts", 26900 + (process.pid % 90))); }); after(() => stop?.());
const deckOf = who => app.Deck.create({ user: who.id, title: "N", status: "ready", cards: [], mcqs: [0, 1, 2].map(i => ({ topic: "Heat", q: "q" + i, options: ["a", "b"], answer: 0 })) });
test("an id of any other form is refused by every route that takes one", { skip }, async () => {
  const who = await person({ examDate: new Date(Date.now() + 20 * 864e5) }), d = await deckOf(who), bad = [undefined, "", "a b", "a:1", "a_b", "a/b", "é", "a\n", "x".repeat(65), 5, null, {}, ["a"], { $ne: null }];
  for (const attempt of bad) for (const [path, more] of [["/answers", { deck: d.id, i: 0, chosen: 0, level: 2 }], ["/results", { topics: [], answers: [] }], ["/test/submit", { topics: [], answers: [] }]]) assert.equal((await call(path === "/test/submit" ? await person() : who, "POST", path, { attempt, ...more })).s, 400, `${path} ${JSON.stringify(attempt)}`);
  assert.equal(await app.Attempt.countDocuments({ user: who.id }), 0);
  for (const attempt of ["x".repeat(64), "3f2504e0-4f89-41d3-9a0c-0305e82c3301"]) assert.equal((await call(who, "POST", "/results", { attempt, elapsed: 30, topics: [{ topic: "Heat", correct: 1, total: 1 }], answers: [] })).s, 200);
  assert.equal(await app.Study.countDocuments({ userId: who.id }), 2);
});
test("a day holds so many sessions, however they are stored; one already begun can go on", { skip }, async () => {
  const who = await person({ examDate: new Date(Date.now() + 20 * 864e5) }), d = await deckOf(who), one = (attempt, i = 0) => call(who, "POST", "/answers", { attempt, deck: d.id, i, chosen: 0, level: 2 }), all = attempt => call(who, "POST", "/results", { attempt, elapsed: 30, topics: [{ topic: "Heat", correct: 1, total: 1 }], answers: [] });
  assert.equal((await one("d1")).s, 200); assert.equal((await all("d2")).s, 200); assert.equal((await call(who, "POST", "/results", { attempt: "d3", elapsed: 30, topics: [], answers: [] })).s, 200, "one with only a time counts too"); assert.equal((await one("d4")).s, 200);
  for (const r of [await one("d5"), await all("d6"), await call(who, "POST", "/test/submit", { attempt: "d7", topics: [], answers: [] })]) { assert.equal(r.s, 429); assert.match(r.d.error, /limit of 4 sessions/); }
  assert.equal((await one("d1", 1)).s, 200); assert.equal((await all("d1")).s, 200); assert.equal((await all("d2")).d.duplicate, true);
  await app.Attempt.updateMany({ user: who.id }, { $set: { at: new Date(Date.now() - 25 * 36e5) } }); assert.equal((await one("d8")).s, 200, "yesterday's are not counted"); assert.equal((await call(await person(), "POST", "/results", { attempt: "d9", topics: [], answers: [] })).s, 200);
});
test("only the first answer to a question in an attempt is stored", { skip }, async () => {
  const who = await person(), d = await deckOf(who), give = chosen => call(who, "POST", "/answers", { attempt: "r1", deck: d.id, i: 0, chosen, level: 2 }); assert.deepEqual((await give(1)).d, { right: false }); assert.deepEqual((await give(0)).d, { right: false, repeat: true });
  const both = await Promise.all([0, 1, 0].map(chosen => call(who, "POST", "/answers", { attempt: "r1", deck: d.id, i: 1, chosen, level: 2 }))); assert.ok(both.some(x => x.s === 200) && both.every(x => [200, 409].includes(x.s))); assert.equal(await app.Attempt.countDocuments({ user: who.id }), 2);
});
