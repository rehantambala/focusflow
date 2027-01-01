// Every answer to a card gets a verdict. The real routes and a temporary MongoDB; the agents service is a stand-in.
import test, { before, after, beforeEach } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs"; import { normal, readShowing, readTyped, readVerdict, sameAnswer } from "../study/cards.js";
let t, real, asked, reply; const PORT = 25600 + (process.pid % 300), LAW = "Entropy of an isolated system never decreases.";
before(async () => { if (skip) return; t = await start("cards", PORT, { AGENTS_URL: "http://127.0.0.1:8001", AGENTS_DAILY_CALLS: "14" }); real = globalThis.fetch;
  globalThis.fetch = async (url, o) => { if (new URL(url).port !== "8001") return real(url, o); asked.push({ path: new URL(url).pathname, body: JSON.parse(o.body) });
    return typeof reply === "number" ? new Response("{}", { status: reply }) : new Response(JSON.stringify(reply), { headers: { "x-agent-call": JSON.stringify({ calls: 1, model: "main" }) } }); }; });
after(async () => { if (skip) return; globalThis.fetch = real; await t.stop(); });
beforeEach(() => { asked = []; reply = { verdict: "partly", missing: "It holds only for an isolated system." }; });
const deckOf = (who, n = 3) => t.app.Deck.create({ user: who.id, title: "Heat", status: "ready", mcqs: [{ topic: "Heat", q: "Which?", options: ["a", "b"], answer: 0 }], cards: Array.from({ length: n }, (_, i) => ({ topic: "Heat", q: `State law ${i}.`, a: LAW })) });
const check = (who, d, k, id, typed = "Entropy goes up", more = {}) => t.call(who, "POST", `/cards/${d.id}/${d.cards[k].id}/check`, { typed, id, ...more }), grade = (who, d, k, id, g, certainty = 2) => t.call(who, "POST", "/review", { deck: d.id, card: d.cards[k].id, grade: g, certainty, id });
const kept = (who, attempt = "s1") => t.app.Attempt.find({ user: who.id, attempt }).lean(), finish = (who, answers, attempt = "s1") => t.call(who, "POST", "/results", { attempt, elapsed: 60, topics: [{ topic: "Heat", correct: 0, total: answers.length }], answers });

test("only the same words or the same number are right without a model", () => {
  for (const [a, b] of [["entropy  of an isolated system never decreases", LAW], ["9.80", "9.8"], ["1,000", "1000."], ["\u22125 J", "-5 J"], ["1,00,000", "100000"], ["**Paging**", "paging"]]) assert.ok(sameAnswer(a, b), `${a} = ${b}`);
  for (const [a, b] of [["5", "-5"], ["3-5", "3.5"], ["x > y", "x < y"], ["5 mW", "5 MW"], ["Co", "CO"], ["n", "n!"], ["a+b", "a-b"], ["", ""], ["1,5", "15"], ["f", "f'"], ["12345678901234567", "12345678901234568"]]) assert.ok(!sameAnswer(a, b), `${a} is not ${b}`);
  assert.equal(normal(null), ""); assert.equal(readTyped("a\u0000b\nc"), "a b\nc"); assert.equal(readTyped("a".repeat(1001)), ""); assert.equal(readTyped({ $gt: "" }), "");
  assert.deepEqual(readShowing("abc-1:12"), { id: "abc-1:12", attempt: "abc-1" }); for (const bad of ["abc", "a b:1", "a:1:2", ":1", "a:1234", 4, null]) assert.equal(readShowing(bad), null);
  assert.equal(readVerdict({ verdict: "yes" }), null); assert.equal(readVerdict({ verdict: "wrong", missing: "w ".repeat(40) }).missing.split(" ").length, 25); assert.equal(readVerdict({ verdict: "right", missing: "x" }).missing, ""); });

test("the same words need no call, others take one, and the same showing never asks twice", { skip }, async () => {
  const who = await t.person(), d = await deckOf(who); let r = await check(who, d, 0, "s1:0", LAW.toUpperCase().replace("ENTROPY", "ENTROPY")); assert.equal(r.d.verdict, "partly", "capitals are left to the model"); asked = [];
  r = await check(who, d, 1, "s1:1", "entropy of an isolated system never decreases"); assert.equal(r.s, 200); assert.deepEqual([r.d.verdict, r.d.by, r.d.suggested, asked.length], ["right", "app", 2, 0]);
  const before = await t.app.allowance(who.id); r = await check(who, d, 2, "s1:2"); assert.deepEqual([r.d.verdict, r.d.by, r.d.missing, r.d.suggested], ["partly", "model", "It holds only for an isolated system.", 1]); assert.equal(asked.length, 1); assert.equal(asked[0].path, "/check-answer"); assert.deepEqual(asked[0].body, { question: "State law 2.", answer: LAW, typed: "Entropy goes up", language: "English" });
  assert.equal((await t.app.allowance(who.id)).used, before.used + 1, "it counts in the allowance"); assert.equal(r.d.left, 8);
  const again = await check(who, d, 2, "s1:2", "something else"); assert.equal(again.d.verdict, "partly"); assert.equal(asked.length, 1); assert.equal((await check(who, d, 1, "s1:2")).s, 409, "one showing is one card");
  const call = await t.app.AgentCall.findOne({ user: who.id, route: "/check-answer" }).lean(); assert.ok(!JSON.stringify(call).includes("goes up"), "what was typed is not in the record of the call"); assert.equal((await t.call(who, "GET", "/allowance?attempt=s1")).d.checks, 8); });

test("an answer is kept when it is given, the learner's grade beside the suggested one, and finishing counts nothing twice", { skip }, async () => {
  const who = await t.person(), d = await deckOf(who); await check(who, d, 0, "s1:0", undefined, { level: 3 }); let rows = await kept(who); assert.equal(rows.length, 1, "kept before the grade"); assert.deepEqual([rows[0].verdict, rows[0].right, rows[0].by, rows[0].certainty, rows[0].typed, rows[0].suggested, rows[0].grade], ["partly", false, "model", 3, "Entropy goes up", 1, undefined]);
  assert.equal((await grade(who, d, 0, "s1:0", 2, 3)).s, 200); assert.equal((await grade(who, d, 1, "s1:1", 2)).s, 200); await grade(who, d, 1, "s1:1", 2);
  rows = await kept(who); assert.equal(rows.length, 2); assert.deepEqual(rows.map(a => [a.by, a.suggested ?? null, a.grade, a.right, a.verdict ?? null]), [["model", 1, 2, false, "partly"], ["you", null, 2, true, null]]);
  const cards = [0, 1].map(k => ({ kind: "recall", topic: "Heat", deck: d.id, card: d.cards[k].id, level: 2, right: k === 1 })); assert.equal((await finish(who, cards)).s, 200); assert.equal((await kept(who)).length, 2, "nothing twice"); assert.equal((await finish(who, cards)).d.duplicate, true); });

test("a wrong or partly right card enters the mistake book and leaves it by the rule for questions", { skip }, async () => {
  const who = await t.person(), d = await deckOf(who); const r = await check(who, d, 0, "s1:0"); assert.ok(r.d.book.retryAt); await grade(who, d, 0, "s1:0", 1); await grade(who, d, 1, "s1:1", 0); await grade(who, d, 2, "s1:2", 2);
  let book = (await t.call(who, "GET", "/mistakes")).d; assert.equal(book.counts.total, 2, "partly right, and not known"); const e = book.items.find(x => x.card === d.cards[0].id); assert.deepEqual([e.type, e.typed, e.missing, e.answer, e.correctStreak], ["card", "Entropy goes up", "It holds only for an isolated system.", LAW, 0]);
  const early = await grade(who, d, 0, "s2:0", 2); assert.equal(early.d.book, undefined, "not due yet, so it does not count"); const due = () => t.app.Mistake.updateOne({ _id: e.id }, { $set: { retryAt: new Date(Date.now() - 1000) } });
  await due(); const redo = (await t.call(who, "GET", "/session?only=mistakes")).d; assert.deepEqual([redo.recall.length, redo.mixed.length], [2, 0]); assert.ok(redo.recall.every(c => c.mistake && c.a === LAW));
  assert.equal((await grade(who, d, 0, "s3:0", 2)).d.book.streak, 1); await grade(who, d, 0, "s3:0", 2); assert.equal((await t.app.Mistake.findById(e.id)).correctStreak, 1, "a repeat counts once"); await due(); assert.equal((await grade(who, d, 0, "s4:0", 2)).d.book.cleared, true);
  await check(who, d, 0, "s5:0"); assert.equal((await t.app.Mistake.findById(e.id)).clearedAt, null, "wrong again, it starts again"); assert.equal((await t.call(who, "POST", `/mistakes/${e.id}/attempt`, { id: "x", chosen: 0 })).s, 400);
  await due(); const short = (await t.call(who, "GET", "/session?only=short")).d; assert.ok(!short.recall.some(c => short.mistakes.some(m => m.id === c.id)), "no card twice in one session"); });

test("ten checks a session, then none; a failed call or a spent allowance leaves the mark to the learner", { skip }, async () => {
  const who = await t.person(), d = await deckOf(who, 14); for (let k = 0; k < 10; k++) assert.equal((await check(who, d, k, `s1:${k}`)).d.verdict, "partly"); let r = await check(who, d, 10, "s1:10"); assert.deepEqual([r.d.verdict, r.d.why, r.d.by, r.d.left], [null, "session", "you", 0]); assert.equal(asked.length, 10);
  assert.equal((await check(who, d, 11, "s1:11", LAW)).d.verdict, "right", "the same words need no call");
  reply = 503; r = await check(who, d, 0, "s2:0"); assert.deepEqual([r.s, r.d.verdict, r.d.why], [200, null, "failed"]); const n = asked.length; assert.equal((await check(who, d, 0, "s2:0")).d.verdict, null); assert.equal(asked.length, n, "a failed call is not made again for the same showing");
  await grade(who, d, 0, "s2:0", 0); const [a] = await kept(who, "s2"); assert.deepEqual([a.by, a.right, a.typed], ["you", false, "Entropy goes up"]);
  reply = { verdict: "sure", missing: "x" }; assert.equal((await check(who, d, 1, "s2:1")).d.verdict, null, "a word that is no verdict is not one"); reply = { verdict: "wrong", missing: "" };
  const used = (await t.app.allowance(who.id)).left; for (let k = 0; k < used; k++) assert.equal((await check(who, d, 2 + k, `s3:${k}`)).d.verdict, "wrong"); r = await check(who, d, 9, "s3:20"); assert.deepEqual([r.s, r.d.verdict, r.d.why, r.d.left], [200, null, "allowance", 0]); });

test("another account gets 404, what is sent is checked, and no cookie means 401", { skip }, async () => {
  const who = await t.person(), other = await t.person(), d = await deckOf(who); assert.equal((await check(other, d, 0, "s1:0")).s, 404); assert.equal((await check(null, d, 0, "s1:0")).s, 401); assert.equal(await t.app.CardCheck.countDocuments({ user: other.id }), 0);
  for (const body of [{ typed: "a" }, { id: "s1:0" }, { id: "s1:0", typed: " " }, { id: "s1:0", typed: "a".repeat(1001) }, { id: "s1:0", typed: { $gt: "" } }, { id: { $gt: "" }, typed: "a" }, { id: "s1:0", typed: "a", level: 4 }]) assert.equal((await t.call(who, "POST", `/cards/${d.id}/${d.cards[0].id}/check`, body)).s, 400, JSON.stringify(body).slice(0, 60));
  for (const path of [`/cards/${d.id}/${"a".repeat(24)}/check`, `/cards/x/${d.cards[0].id}/check`]) assert.equal((await t.call(who, "POST", path, { id: "s1:0", typed: "a" })).s, 404); assert.equal(asked.length, 0); });

test("deleting a file removes its checks, and the export and the deletion of an account include them", { skip }, async () => {
  const who = await t.person(), a = await deckOf(who), b = await deckOf(who); await check(who, a, 0, "s1:0"); await check(who, b, 0, "s1:1"); const file = (await t.call(who, "GET", "/me/export")).d; assert.equal(file.cardChecks.length, 2); assert.equal(file.attempts[0].typed, "Entropy goes up");
  await t.app.Deck.deleteOne({ _id: a._id }); await t.app.removeDeck(a); assert.deepEqual((await t.app.CardCheck.find({ user: who.id }).lean()).map(x => x.deck), [b.id]); assert.equal((await kept(who)).length, 1); assert.equal(await t.app.Mistake.countDocuments({ userId: who.id }), 1);
  assert.equal((await t.call(who, "DELETE", "/me", {})).s, 200); assert.equal(await t.app.CardCheck.countDocuments({ user: who.id }), 0); });
