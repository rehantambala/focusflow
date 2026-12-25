// What a look at the notebook reads from the database. Real routes and a temporary MongoDB.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs";
let app, person, call, stop, mongoose; before(async () => { if (!skip) ({ app, person, call, stop, mongoose } = await start("reads", 27500 + (process.pid % 90))); }); after(() => stop?.());
const Q = q => ({ topic: "Heat", q, options: ["a", "b", "c", "d"], answer: 0 }), deckOf = (who, n = 5) => app.Deck.create({ user: who.id, title: "N", status: "ready", cards: [{ topic: "Heat", q: "a", a: "b" }], mcqs: Array.from({ length: n }, (_, i) => Q("q" + i)) });
const wrong = (who, d, i, k = "s") => call(who, "POST", "/answers", { attempt: k, deck: d.id, i, chosen: 1, level: 2 });
test("the notebook reads only the materials its entries name, and only their questions", { skip }, async () => {
  const who = await person(), a = await deckOf(who), b = await deckOf(who); await wrong(who, a, 0); const reads = async path => { const seen = []; mongoose.set("debug", (c, m, f, o) => { if (c === "decks" && m === "find") seen.push([f, o]); }); let out; try { out = await call(who, "GET", path); } finally { mongoose.set("debug", false); } return { seen, d: out.d }; };
  for (const path of ["/mistakes", "/session?only=mistakes"]) { const { seen, d } = await reads(path); assert.equal((d.items || d.mixed).length, 1); assert.equal(seen.length, 1); assert.deepEqual(seen[0][0]._id?.$in?.map(String), [a.id], path); assert.deepEqual(Object.keys(seen[0][1].projection), ["mcqs"]); }
  assert.ok(b.id); const none = await person(); await deckOf(none); assert.equal((await call(none, "GET", "/mistakes")).d.counts.total, 0);
});
