// The totals the analyst reads, counted by a real database.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs"; import { answerTotals } from "../study/tallies.js"; import mongoose from "mongoose";
let app, person, stop; before(async () => { if (!skip) ({ app, person, stop } = await start("tallies", 27700 + (process.pid % 90))); }); after(() => stop?.());
test("a question left blank in a paper says nothing about its topic", { skip }, async () => {
  const who = await person(), row = (outcome, right, i) => ({ user: who.id, attempt: "a", topic: "Heat", deck: "", qIndex: i, right, certainty: right ? 3 : 0, kind: "mixed", outcome });
  await app.Attempt.insertMany([row("correct", true, 0), row("wrong", false, 1), row("unattempted", false, 2), row(undefined, true, 3)]);
  const rows = await app.Attempt.aggregate(answerTotals(new mongoose.Types.ObjectId(String(who.id)), new Date())), n = right => rows.filter(x => x.right === right).reduce((s, x) => s + x.n, 0);
  assert.equal(n(true), 2, "an answer stored without an outcome still counts"); assert.equal(n(false), 1);
});
