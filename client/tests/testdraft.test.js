import test from "node:test"; import assert from "node:assert/strict";
import { DRAFT_KEY, answers, readDraft, writeDraft, discardDraft, clock, resumeLine } from "../src/lib/testdraft.js";

const memory = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), size: () => m.size }; };
const qs = Array.from({ length: 4 }, (_, k) => ({ q: "Q" + k, topic: "T", options: ["a", "b"], answer: 0, deck: "d", i: k }));
const answer = (k, chosen) => ({ topic: "T", level: 2, right: chosen === 0, deck: "d", i: k, chosen, kind: "mixed" });

test("a reload in the middle of a test keeps the answers, the position and the time", () => {
  const store = memory(); writeDraft(store, { attempt: "a1", qs, i: 2, log: [answer(0, 0), answer(1, 1)], elapsed: 95.7 });
  const back = readDraft(store); // a reload reads what was written
  assert.equal(back.attempt, "a1"); assert.equal(back.i, 2); assert.deepEqual(back.log.map(a => a && a.chosen), [0, 1, null, null]); assert.equal(back.elapsed, 95); assert.equal(back.qs.length, 4);
});

test("an answer is kept as soon as it is given, wherever it is in the paper", () => {
  const store = memory(); writeDraft(store, { attempt: "a1", qs, i: 0, log: [], elapsed: 3 }); assert.equal(answers(readDraft(store)).length, 0);
  writeDraft(store, { attempt: "a1", qs, i: 0, log: [null, null, null, answer(3, 1)], later: [1, 9, "x"], elapsed: 9 });
  const back = readDraft(store); assert.equal(answers(back).length, 1); assert.equal(back.log[3].chosen, 1); assert.deepEqual(back.later, [1], "only places in the paper");
  writeDraft(store, { attempt: "a1", qs, i: 0, log: [answer(2, 1), answer(1, 1)], elapsed: 12 }); assert.deepEqual(readDraft(store).log.map(Boolean), [false, true, false, false], "an answer to another question cannot be real");
  writeDraft(store, { attempt: "a1", qs, i: 4, log: [], elapsed: 1 }); assert.equal(readDraft(store).i, 3, "a paper kept at its end opens at its last question");
});

test("saving the same state twice is harmless", () => {
  const store = memory(), d = { attempt: "a1", qs, i: 1, log: [answer(0, 0)], elapsed: 20 };
  writeDraft(store, d); const once = store.getItem(DRAFT_KEY); writeDraft(store, d); writeDraft(store, d);
  assert.equal(store.getItem(DRAFT_KEY), once); assert.equal(store.size(), 1);
});

test("the draft stays until it is discarded", () => {
  const store = memory(); writeDraft(store, { attempt: "a1", qs, i: 1, log: [answer(0, 0)] });
  assert.ok(readDraft(store)); assert.ok(readDraft(store)); // reading does not remove it
  discardDraft(store); assert.equal(readDraft(store), null); discardDraft(store); // discarding twice is harmless
});

test("unreadable or inconsistent drafts are ignored, not trusted", () => {
  for (const bad of ["", "not json", "null", "[]", '{"attempt":"a","qs":[],"log":[],"i":-1}', '{"attempt":"a","qs":[],"log":[],"i":3}', '{"qs":[],"log":[],"i":0}', '{"attempt":"a","qs":"x","log":[],"i":0}', '{"attempt":"a","qs":[],"log":{},"i":0}']) {
    const store = memory(); store.setItem(DRAFT_KEY, bad); assert.equal(readDraft(store), null, bad);
  }
  const store = memory(); store.setItem(DRAFT_KEY, JSON.stringify({ attempt: "a", qs, log: [], i: 0, elapsed: "soon" })); assert.equal(readDraft(store).elapsed, 0);
});

test("a device that cannot keep the draft reports it", () => {
  const full = { getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem: () => {} };
  assert.equal(writeDraft(full, { attempt: "a", qs, i: 0, log: [] }), false); assert.equal(readDraft(full), null);
});

test("time and the resume line read plainly", () => {
  assert.equal(clock(0), "0:00"); assert.equal(clock(65), "1:05"); assert.equal(clock(3600), "60:00"); assert.equal(clock(-4), "0:00"); assert.equal(clock(59.9), "0:59");
  assert.equal(resumeLine({ i: 2, qs, log: [answer(0, 0), answer(1, 0)], elapsed: 125 }), "Question 3 of 4, 2 answers kept, 2:05 spent. Kept on this device.");
  assert.equal(resumeLine({ i: 1, qs, log: [answer(0, 0)], elapsed: 0 }), "Question 2 of 4, 1 answer kept, 0:00 spent. Kept on this device.");
});
