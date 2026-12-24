import test from "node:test"; import assert from "node:assert/strict";
import { interleaveTopics } from "../study/order.js";
const cards = spec => [...spec].map((topic, id) => ({ topic, id }));
const read = out => out.map(c => c.topic).join("");

test("topics take turns, the most urgent first within each", () => {
  const out = interleaveTopics(cards("AAABBBCCC"), c => c.topic);
  assert.equal(read(out), "ABCABCABC"); assert.deepEqual(out.filter(c => c.topic === "A").map(c => c.id), [0, 1, 2]);
});
test("a large topic is spread through the session, not left in a block at the end", () => {
  assert.doesNotMatch(read(interleaveTopics(cards("AAAAAAAAAABBBBB"), c => c.topic)), /AAA/);
});
test("one topic alone still comes through whole", () => assert.equal(read(interleaveTopics(cards("AAAA"), c => c.topic)), "AAAA"));
test("never three in a row while another topic is due, whatever the mix and the length", () => {
  let seed = 7; const rand = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 500; round++) {
    const list = cards(Array.from({ length: 1 + rand(30) }, () => "ABCD"[rand(1 + rand(4))]).join("")), n = 1 + rand(30), out = interleaveTopics(list, c => c.topic, n);
    assert.equal(out.length, Math.min(n, list.length));
    for (let i = 2; i < out.length; i++) {
      const t = out[i].topic; if (out[i - 1].topic !== t || out[i - 2].topic !== t) continue;
      const before = new Set(out.slice(0, i).map(c => c.id)); assert.ok(list.every(c => before.has(c.id) || c.topic === t), `${read(out)} from ${read(list)}`);
    }
    assert.equal(read(out), read(interleaveTopics(list, c => c.topic, n)));
  }
});
