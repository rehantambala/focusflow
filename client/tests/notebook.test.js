import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
const store = { "ff.user": JSON.stringify({ timezone: "Asia/Kolkata", rolloverHour: 4 }) }; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
const { backLine, backOn, commonest, wordsOf, choseLine } = await import("../src/lib/notebook.js"), { METHOD } = await import("../src/lib/methods.js");
test("the day an entry comes back is counted in study days", () => {
  const now = Date.parse("2026-12-25T06:30:00Z"), at = s => ({ retryAt: s });
  assert.equal(backLine(at("2026-12-25T22:30:00Z"), now), "Back: tomorrow"); assert.equal(backLine(at("2026-12-27T22:30:00Z"), now), "Back: in 3 days"); assert.equal(backLine(at("2026-12-24T22:30:00Z"), now), "Back: today");
  assert.equal(backLine(at("2026-12-25T22:30:00Z"), Date.parse("2026-12-25T21:00:00Z")), "Back: tomorrow", "at 02:30 the study day has not changed yet");
});
test("a card's return is told in days and with its date", () => {
  const now = Date.parse("2026-12-25T06:30:00Z"); assert.equal(backOn("2026-12-26T06:30:00Z", now), "Back tomorrow, Saturday 26 December."); assert.equal(backOn("2026-12-28T06:30:00Z", now), "Back in 3 days, on Monday 28 December."); assert.equal(backOn("2026-12-25T06:31:00Z", now), "Back today.");
});
test("the nine method cards are the concept's, word for word, and lead to pages that exist", async () => {
  const { CARDS } = await import("../src/lib/methodcards.js"), page = readFileSync(new URL("../../design/concept.html", import.meta.url), "utf8"), MS = JSON.parse(/MS=(\[\[.*?\]\]),NB=/s.exec(page)[1]), shell = readFileSync(new URL("../src/Shell.jsx", import.meta.url), "utf8");
  assert.deepEqual(CARDS.map(c => [c.name, c.from, c.tag, c.about, c.evidence]), MS.map(m => m.slice(0, 5))); for (const c of CARDS) assert.ok(new RegExp(`["{ ]${c.go}"?: "`).test(shell), c.go);
  const { METHODS } = await import("../../server/study/week.js"), { methodsOf } = await import("../src/lib/methods.js"); assert.deepEqual(methodsOf(null), METHODS); assert.deepEqual(CARDS.map(c => METHODS[c.id]), MS.map(m => !!m[5])); assert.equal(methodsOf({ preferences: { methods: { redSheet: false } } }).redSheet, false);
});
test("the most common cause, or none", () => { assert.deepEqual((x => [x.cause.id, x.n])(commonest({ concept: 1, formula: 0, careless: 3, misread: 1 })), ["careless", 3]); assert.equal(commonest({ concept: 0, formula: 0, careless: 0, misread: 0 }), null); });
test("an answer is shown by its words, letters or number", () => { assert.equal(wordsOf({ type: "mcq", options: ["One.", "Two"] }, 0), "One"); assert.equal(wordsOf({ type: "msq", options: ["a", "b", "c"] }, [0, 2]), "A and C"); assert.equal(wordsOf({ type: "nat" }, 9.8), "9.8"); assert.match(choseLine(0), /^You chose \{chosen\}\. /); });
test("the evidence notes are the concept's, word for word", () => {
  const source = /var MT=(\{.*\});/.exec(readFileSync(new URL("../../design/concept.html", import.meta.url), "utf8"))[1], MT = JSON.parse(source);
  for (const [k, v] of Object.entries(METHOD)) assert.deepEqual(v, MT[k], k);
});
