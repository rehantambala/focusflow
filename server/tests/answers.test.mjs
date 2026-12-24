import test from "node:test"; import assert from "node:assert/strict";
import { answersToDrop } from "../study/answers.js";

const A = "aaa", B = "bbb";
const decks = [{ _id: B, cards: [{ topic: "Enthalpy" }], mcqs: [{ topic: "Enthalpy" }, { topic: "Enthalpy", marks: 2 }] }];   // deck A was deleted; deck B remains
const at = (_id, o) => ({ _id, attempt: "p1", topic: "Entropy", deck: A, qIndex: 0, right: true, certainty: 3, kind: "mixed", outcome: "correct", marks: 4, penalty: 0, ...o });

test("answers from the deleted deck go; those from another deck of the same owner stay", () => {
  const attempts = [at(1), at(2, { deck: B, topic: "Enthalpy", right: false, outcome: "wrong", marks: -1, penalty: 1, certainty: 1 }), at(3, { deck: A, kind: "recall", outcome: undefined })];
  const out = answersToDrop({ deck: A, attempts, results: [], scores: [], decks });
  assert.deepEqual(out.attempts, [1, 3]);
});

test("an older answer with no deck goes only when its topic is in no remaining deck", () => {
  const attempts = [at(1, { deck: undefined, topic: "Heart comparison" }), at(2, { deck: "", topic: "Enthalpy" }), at(3, { deck: undefined, topic: "Enthalpy" })];
  assert.deepEqual(answersToDrop({ deck: A, attempts, results: [], scores: [], decks }).attempts, [1]);
});

test("a result is worked out again from the answers that stay, and removed when none stay", () => {
  const attempts = [at(1), at(2, { topic: "Enthalpy", deck: B, right: false, outcome: "wrong", marks: -1, penalty: 1, certainty: 2 }), at(3, { topic: "Enthalpy", deck: B, certainty: 1 }), at(4, { attempt: "p2" })];
  const results = [{ _id: "r1", attempt: "p1", topic: "Entropy" }, { _id: "r2", attempt: "p1", topic: "Enthalpy" }, { _id: "r3", attempt: "p2", topic: "Entropy" }, { _id: "r4", attempt: "", topic: "Heart comparison" }, { _id: "r5", attempt: "", topic: "Enthalpy" }, { _id: "r6", attempt: "p9", topic: "Entropy" }];
  const out = answersToDrop({ deck: A, attempts, results, scores: [], decks });
  assert.deepEqual(out.results, ["r1", "r3", "r4"]);
  assert.deepEqual(out.resultSet, [{ _id: "r2", set: { total: 2, correct: 1, confidentWrong: 1 } }]);   // r5 and r6 name nothing that was deleted
});

test("a score is worked out again from the answers that stay: marks, penalty, counts and the most it could have been", () => {
  const attempts = [at(1), at(2, { deck: B, qIndex: 0, outcome: "correct", marks: 4 }), at(3, { deck: B, qIndex: 1, right: false, outcome: "wrong", marks: -1, penalty: 1 }), at(4, { deck: B, qIndex: 0, outcome: "unattempted", marks: 0, penalty: 0 })];
  const scores = [{ _id: "s1", attempt: "p1", rule: "JEE_MAIN" }, { _id: "s2", attempt: "p1x", rule: "JEE_MAIN" }];
  const out = answersToDrop({ deck: A, attempts, results: [], scores, decks });
  assert.deepEqual(out.scoreSet, [{ _id: "s1", set: { marks: 4, penalty: 1, net: 3, correct: 1, wrong: 1, unattempted: 1, maxMarks: 12 } }]);   // three questions of 4 marks
  const gate = answersToDrop({ deck: A, attempts, results: [], scores: [{ _id: "s1", attempt: "p1", rule: "GATE" }], decks });
  assert.equal(gate.scoreSet[0].set.maxMarks, 4, "GATE: 1 + 2 + 1 marks, as the questions say");
  const generic = answersToDrop({ deck: A, attempts, results: [], scores: [{ _id: "s1", attempt: "p1", rule: "generic" }], decks });
  assert.equal(generic.scoreSet[0].set.maxMarks, 9, "certainty marking: 3 for each question that stays");
});

test("a score with no answers left is removed, an untouched paper is left alone, and an unknown rule is reported", () => {
  const attempts = [at(1), at(2, { attempt: "p3", deck: B, topic: "Enthalpy" })];
  const scores = [{ _id: "s1", attempt: "p1", rule: "GATE" }, { _id: "s3", attempt: "p3", rule: "GATE" }];
  const out = answersToDrop({ deck: A, attempts, results: [], scores, decks });
  assert.deepEqual([out.scores, out.scoreSet], [["s1"], []]);
  const odd = answersToDrop({ deck: A, attempts: [at(1), at(2, { deck: B })], results: [], scores: [{ _id: "s9", attempt: "p1", rule: "RETIRED" }], decks });
  assert.deepEqual(odd.uncorrected, ["s9"]);
});

test("the sweep takes every deleted deck at once and leaves rows that carry no deck id", () => {
  const attempts = [at(1), at(2, { deck: "ccc", attempt: "p2" }), at(3, { deck: undefined, topic: "Heart comparison" }), at(4, { deck: B, topic: "Enthalpy" })];
  const out = answersToDrop({ deck: [A, "ccc"], attempts, results: [{ _id: "r1", attempt: "", topic: "Heart comparison" }], scores: [], decks, legacy: false });
  assert.deepEqual([out.attempts, out.results], [[1, 2], []]);
});
