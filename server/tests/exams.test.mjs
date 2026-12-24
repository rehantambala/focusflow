import test from "node:test"; import assert from "node:assert/strict";
import { PROFILES, RULES, ruleFor, ruleIdFor, scoreQuestion, scoreTest, isCorrect, marksFor } from "../study/exams.js";

const mcq = (answer = 1, extra = {}) => ({ type: "mcq", answer, ...extra });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} is not ${b}`);

test("an exam maps to a rule; anything else is marked as before", () => {
  assert.equal(ruleIdFor("GATE"), "GATE"); assert.equal(ruleIdFor("JEE"), "JEE_MAIN");
  for (const e of ["University semester", "Other", "", undefined, null, "gate", "constructor", "__proto__"]) assert.equal(ruleIdFor(e), "generic", String(e));
  assert.equal(ruleFor("JEE").id, "JEE_MAIN");
});

test("every rule states itself in one line", () => {
  for (const r of Object.values(RULES)) { assert.ok(r.line.startsWith("Marking:")); assert.ok(!r.line.includes("\n")); }
});

test("JEE Main: +4 right, -1 wrong, 0 unattempted, for multiple-choice and numerical", () => {
  const r = RULES.JEE_MAIN;
  assert.deepEqual(scoreQuestion(r, mcq(1), 1), { outcome: "correct", marks: 4, penalty: 0, net: 4 });
  assert.deepEqual(scoreQuestion(r, mcq(1), 2), { outcome: "wrong", marks: 0, penalty: 1, net: -1 });
  assert.deepEqual(scoreQuestion(r, mcq(1), null), { outcome: "unattempted", marks: 0, penalty: 0, net: 0 });
  assert.deepEqual(scoreQuestion(r, { type: "nat", answer: 12.5 }, "12.5"), { outcome: "correct", marks: 4, penalty: 0, net: 4 });
  assert.deepEqual(scoreQuestion(r, { type: "nat", answer: 12.5 }, 13), { outcome: "wrong", marks: 0, penalty: 1, net: -1 });
  assert.equal(scoreQuestion(r, { type: "nat", answer: 12.5 }, "").outcome, "unattempted");
});

test("JEE Main ignores any marks a question carries", () => {
  assert.equal(marksFor(RULES.JEE_MAIN, mcq(0, { marks: 2 })), 4);
});

test("GATE: a wrong multiple-choice answer costs one third of its marks", () => {
  const r = RULES.GATE;
  assert.deepEqual(scoreQuestion(r, mcq(1, { marks: 1 }), 1), { outcome: "correct", marks: 1, penalty: 0, net: 1 });
  const w1 = scoreQuestion(r, mcq(1, { marks: 1 }), 0); near(w1.penalty, 1 / 3); near(w1.net, -1 / 3);
  const w2 = scoreQuestion(r, mcq(1, { marks: 2 }), 0); near(w2.penalty, 2 / 3); near(w2.net, -2 / 3);
  assert.equal(scoreQuestion(r, mcq(1, { marks: 2 }), 1).marks, 2);
});

test("GATE: marks other than 1 or 2 fall back to 1", () => {
  for (const m of [0, 3, -1, "2", undefined, null, NaN]) assert.equal(marksFor(RULES.GATE, mcq(0, { marks: m })), 1, String(m));
});

test("GATE: multiple-select and numerical questions carry no penalty and no partial credit", () => {
  const r = RULES.GATE, msq = { type: "msq", answer: [0, 2], marks: 2 }, nat = { type: "nat", answer: 7, marks: 2 };
  assert.deepEqual(scoreQuestion(r, msq, [2, 0]), { outcome: "correct", marks: 2, penalty: 0, net: 2 });
  assert.deepEqual(scoreQuestion(r, msq, [0]), { outcome: "wrong", marks: 0, penalty: 0, net: 0 }); // a subset earns nothing
  assert.deepEqual(scoreQuestion(r, msq, [0, 1, 2]), { outcome: "wrong", marks: 0, penalty: 0, net: 0 }); // a superset earns nothing
  assert.deepEqual(scoreQuestion(r, nat, 8), { outcome: "wrong", marks: 0, penalty: 0, net: 0 });
  assert.deepEqual(scoreQuestion(r, nat, 7), { outcome: "correct", marks: 2, penalty: 0, net: 2 });
});

test("generic: certainty marks are what the app used before", () => {
  const r = RULES.generic;
  for (const [level, right, wrong] of [[1, 1, 0], [2, 2, -2], [3, 3, -6]]) {
    assert.equal(scoreQuestion(r, mcq(1), 1, { certainty: level }).net, right, `right ${level}`);
    assert.equal(scoreQuestion(r, mcq(1), 0, { certainty: level }).net, wrong, `wrong ${level}`);
  }
  assert.deepEqual(scoreQuestion(r, mcq(1), 0, { certainty: 1 }), { outcome: "wrong", marks: 0, penalty: 0, net: 0 }); // no negative zero
  assert.equal(scoreQuestion(r, mcq(1), null, { certainty: 3 }).net, 0);
  for (const c of [0, 9, undefined, null]) { assert.deepEqual(scoreQuestion(r, mcq(1), 1, { certainty: c }), { outcome: "correct", marks: 0, penalty: 0, net: 0 }, String(c)); assert.deepEqual(scoreQuestion(r, mcq(1), 0, { certainty: c }), { outcome: "wrong", marks: 0, penalty: 0, net: 0 }, String(c)); } // not stated: not scored
  assert.deepEqual(scoreQuestion(r, mcq(1), 0, { certainty: 3 }), { outcome: "wrong", marks: 0, penalty: 6, net: -6 });
});

test("mcq: only the exact option is right", () => {
  assert.equal(isCorrect("mcq", 2, 2), true); assert.equal(isCorrect("mcq", 2, 3), false);
  for (const bad of ["2", 2.5, [2], null, undefined, NaN, {}]) assert.equal(isCorrect("mcq", 2, bad), false, String(bad));
  assert.equal(isCorrect("mcq", 0, 0), true); // option A is index 0 and must not be mistaken for no answer
  assert.equal(scoreQuestion(RULES.JEE_MAIN, mcq(0), 0).outcome, "correct");
});

test("msq: an exact set match, in any order, ignoring repeats", () => {
  assert.equal(isCorrect("msq", [1, 3], [3, 1]), true); assert.equal(isCorrect("msq", [1, 3], [1, 1, 3]), true);
  for (const bad of [[1], [1, 2, 3], [], "13", 1, null, undefined]) assert.equal(isCorrect("msq", [1, 3], bad), false, JSON.stringify(bad));
});

test("nat: inside the key's range, both ends included", () => {
  const key = { min: 9.5, max: 10.5 };
  for (const good of [9.5, 10, 10.5, "10", " 10.25 "]) assert.equal(isCorrect("nat", key, good), true, String(good));
  for (const bad of [9.49, 10.51, "abc", "", "   ", NaN, Infinity, null, undefined, [10], {}]) assert.equal(isCorrect("nat", key, bad), false, String(bad));
  assert.equal(isCorrect("nat", { min: -2, max: -1 }, -1.5), true);
  assert.equal(scoreQuestion(RULES.GATE, { type: "nat", answer: key, marks: 2 }, 10.4).outcome, "correct");
});

test("nat: a single value, or a range such as \"8 to 8\", accepts that value only", () => {
  for (const key of [8, { min: 8, max: 8 }]) {
    assert.equal(isCorrect("nat", key, 8), true); assert.equal(isCorrect("nat", key, "8.0"), true);
    assert.equal(isCorrect("nat", key, 8.001), false); assert.equal(isCorrect("nat", key, 7.999), false);
  }
});

test("nat: a key that is not a range marks nothing right", () => {
  for (const key of [undefined, null, "8", {}, { min: 8 }, { max: 8 }, { min: 9, max: 8 }, { min: "8", max: "8" }, NaN]) assert.equal(isCorrect("nat", key, 8), false, JSON.stringify(key));
});

test("an unattempted question is never marked wrong", () => {
  for (const rule of Object.values(RULES)) for (const blank of [null, undefined, "", [], NaN]) {
    const s = scoreQuestion(rule, mcq(1), blank, { certainty: 3 }); assert.equal(s.outcome, "unattempted"); assert.equal(s.net, 0); assert.equal(s.penalty, 0);
  }
  assert.equal(scoreQuestion(RULES.JEE_MAIN, mcq(1), 0).outcome, "wrong"); // zero is an answer
});

test("an unknown question type is scored as multiple-choice", () => {
  assert.equal(scoreQuestion(RULES.JEE_MAIN, { type: "essay", answer: 1 }, 1).outcome, "correct");
});

test("a whole paper totals marks, penalty and counts", () => {
  const items = [{ q: mcq(0), response: 0 }, { q: mcq(0), response: 1 }, { q: mcq(0), response: null }, { q: { type: "nat", answer: 5 }, response: 5 }, { q: { type: "nat", answer: 5 }, response: 6 }];
  const t = scoreTest(RULES.JEE_MAIN, items);
  assert.deepEqual([t.marks, t.penalty, t.net, t.maxMarks], [8, 2, 6, 20]);
  assert.deepEqual([t.correct, t.wrong, t.unattempted], [2, 2, 1]); assert.equal(t.rule, "JEE_MAIN"); assert.equal(t.questions.length, 5);
  const g = scoreTest(RULES.GATE, [{ q: mcq(0, { marks: 2 }), response: 1 }, { q: mcq(0, { marks: 1 }), response: 1 }, { q: mcq(0, { marks: 1 }), response: 0 }]);
  near(g.penalty, 1); near(g.net, 0); assert.equal(g.maxMarks, 4);
  const c = scoreTest(RULES.generic, [{ q: mcq(0), response: 0, certainty: 3 }, { q: mcq(0), response: 1, certainty: 2 }]); assert.equal(c.net, 1); assert.equal(c.penalty, 2); assert.equal(c.maxMarks, 6);
  const e = scoreTest(RULES.GATE, []); assert.deepEqual([e.net, e.maxMarks, e.questions.length], [0, 0, 0]);
});
test("NEET is marked +4, -1, 0 over 180 questions and says it is provisional", () => {
  const r = RULES.NEET;
  assert.equal(ruleIdFor("NEET"), "NEET"); assert.equal(r.provisional, true); assert.equal(r.questions, 180);
  assert.equal(r.note, "2026 pattern; the 2027 bulletin has not been published"); assert.ok(r.line.includes(r.note));
  const q = { type: "mcq", answer: 1 }, one = response => scoreQuestion(r, q, response).net;
  assert.deepEqual([one(1), one(2), one(null)], [4, -1, 0]);
});


test("wrong answers cost exactly what the profile says, in thirds", () => {
  const net = (rule, q, response) => scoreQuestion(rule, q, response).net;
  assert.equal(net(RULES.JEE_MAIN, { type: "nat", answer: 5 }, 6), -1);
  assert.equal(net(RULES.GATE, mcq(0, { marks: 2 }), 1), -2 / 3);
  assert.equal(net(RULES.GATE, { type: "msq", answer: [0, 1], marks: 2 }, [0]), 0);
  assert.equal(net(RULES.GATE, { type: "nat", answer: 5, marks: 2 }, 6), 0);
  assert.equal(net(RULES.NEET, mcq(0), 1), -1);
  const wrong = marks => ({ q: mcq(0, { marks }), response: 1 }), t = scoreTest(RULES.GATE, [...Array(3).fill(wrong(1)), ...Array(3).fill(wrong(2))]);
  assert.deepEqual([t.penalty, t.net], [3, -3]);
});

test("each profile's sections add up to its paper", () => {
  const total = (p, f) => p.sections.reduce((n, s) => n + f(s), 0);
  for (const p of [PROFILES.JEE_MAIN, PROFILES.NEET]) assert.equal(total(p, s => s.count * s.correct), p.totalMarks);
  assert.equal(total(PROFILES.GATE, s => s.marks), PROFILES.GATE.totalMarks);
  assert.equal(PROFILES.NEET.verified, false); assert.equal(PROFILES.JEE_ADVANCED.sections, null);
});
