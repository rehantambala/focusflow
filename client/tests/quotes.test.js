import assert from "node:assert/strict"; import { QUOTES, quoteFor, dayNumber, poolOf, orderOf, sourceText } from "../src/landing/quotes.js";
const day = n => new Date(Date.UTC(2026, 11, 1) + n * 864e5);
assert.ok(QUOTES.length >= 40, `at least 40 quotations are wanted, there are ${QUOTES.length}`);
for (const q of QUOTES) {
  assert.ok(q.id && q.text.length > 20 && q.author && q.slug && q.years && q.source.work, `${q.id} is incomplete`);
  assert.ok(q.verifiedBy.length >= 2 && new Set(q.verifiedBy).size === q.verifiedBy.length, `${q.id} needs two addresses`);
  assert.ok(q.verifiedBy.every(u => /^https?:\/\//.test(u)), q.id);
  if (q.portrait) assert.ok(q.credit && q.licence && q.pageUrl, `${q.id} shows a portrait without its credit`);
}
assert.equal(new Set(QUOTES.map(q => q.id)).size, QUOTES.length); assert.equal(new Set(QUOTES.map(q => q.text)).size, QUOTES.length);
// Midnight in India is 18:30 UTC.
assert.equal(dayNumber(new Date("2026-12-12T18:29:00Z")) + 1, dayNumber(new Date("2026-12-12T18:30:00Z")));
assert.equal(quoteFor(new Date("2026-12-11T18:30:00Z")), quoteFor(new Date("2026-12-12T18:29:00Z")));
for (let start = 0; start < 90; start++) assert.equal(new Set(Array.from({ length: 40 }, (_, i) => quoteFor(day(start + i)).id)).size, 40, "no repeat within 40 days");
for (let i = 0; i < QUOTES.length; i++) assert.notEqual(quoteFor(day(i)).slug, quoteFor(day(i + 1)).slug, "one author two days running");
// Fewer than seven portraits: everything rotates. Seven or more: only those.
const fake = n => Array.from({ length: 12 }, (_, i) => ({ id: "q" + i, slug: "a" + i, portrait: i < n ? "p.webp" : null }));
assert.equal(poolOf(fake(6)).length, 12); assert.equal(poolOf(fake(7)).length, 7); assert.equal(orderOf(fake(0)).length, 12);
assert.match(sourceText({ source: { work: "Walden", year: 1854, location: "Reading" } }), /^Walden, 1854, Reading$/);
console.log("quote tests passed");
