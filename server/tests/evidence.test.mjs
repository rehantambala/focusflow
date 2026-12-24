import test from "node:test"; import assert from "node:assert/strict";
import { sourceOf, withSources, plain, QUOTE_CHARS } from "../study/evidence.js";

const pages = [{ n: 11, text: "Intro to heat." }, { n: 12, text: "The entropy of an isolated sys-\ntem never   decreases — Clausius.\nPower is $P = V I$ in a resistor." }];
const card = (quote, page = 12) => ({ q: "q", a: "a", page, quote });

test("a span is found despite spacing, dashes, dollar signs and a word split at a line end", () => {
  assert.deepEqual(sourceOf(card("entropy of an isolated system never decreases - Clausius"), pages.map(p => ({ n: p.n, text: plain(p.text) }))), { page: 12, quote: "entropy of an isolated system never decreases - Clausius" });
  assert.equal(withSources([card("Power is P = V I in a resistor")], pages)[0].src.page, 12);
});

test("a wrong page number is corrected from where the span really is", () => {
  assert.equal(withSources([card("entropy of an isolated system", 3)], pages, { material: "d1", unit: "page" })[0].src.page, 12);
});

test("unsupported cards are dropped, and the model's own fields are not kept", () => {
  const out = withSources([card("entropy of an isolated system never decreases"), card("Entropy always falls in an isolated system"), card("heat"), card("")], pages, { material: "d1", unit: "page" });
  assert.equal(out.length, 1); assert.deepEqual(out[0], { q: "q", a: "a", src: { material: "d1", unit: "page", page: 12, quote: "entropy of an isolated system never decreases" } });
});

test("when nothing can be confirmed, items are kept and marked unverified", () => {
  const out = withSources([card("made up from nothing at all")], pages, { material: "d1", unit: "page" });
  assert.deepEqual(out[0].src, { material: "d1", unit: "page", status: "unverified" });
});

test("a stored span is at most 200 characters", () => {
  const long = "heat flows ".repeat(40), out = withSources([card(long, 1)], [{ n: 1, text: long }]);
  assert.ok(out[0].src.quote.length <= QUOTE_CHARS);
});
