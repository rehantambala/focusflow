// Marking rules as data, and a pure scorer. Nothing here reads a database or the network.
//
// Sources and confidence:
//  - JEE Main: the structure (single-correct multiple-choice and numerical questions) and the presence of negative marking come from the
//    NTA notice of 24 Oct 2026. The amounts (+4 and -1) and the application of the penalty to numerical questions come from secondary
//    pages and are UNVERIFIED.
//  - GATE: every rule below (1 or 2 marks, a penalty of one third of the marks for a wrong multiple-choice answer, no penalty for
//    multiple-select or numerical questions, no partial credit) comes from secondary pages and is UNVERIFIED.
//  - generic: the app's own certainty marking, unchanged from before exam rules existed.
//
// Question types: "mcq" (one option, `answer` is its index), "msq" (several options, `answer` is a list of indices, an exact match is needed)
// and "nat" (a number, `answer` is the value, compared within a tolerance).

export const TYPES = ["mcq", "msq", "nat"];

export const RULES = {
  generic: {
    id: "generic", label: "Certainty marking",
    line: "Marking: certainty marks. A right answer earns 1, 2 or 3 by how sure you were; a wrong one costs 0, 2 or 6. An answer without a stated certainty earns or costs nothing.",
    certainty: { right: { 1: 1, 2: 2, 3: 3 }, wrong: { 1: 0, 2: -2, 3: -6 } },
  },
  JEE_MAIN: {
    id: "JEE_MAIN", label: "JEE Main",
    line: "Marking: JEE Main. +4 for a correct answer, -1 for a wrong multiple-choice or numerical answer, 0 if unattempted (amounts UNVERIFIED).",
    marks: { flat: 4 },
    penalty: { mcq: { flat: 1 }, msq: { flat: 1 }, nat: { flat: 1 } }, // msq is not a JEE Main type; it follows mcq here so that the scorer is total
  },
  GATE: {
    id: "GATE", label: "GATE",
    line: "Marking: GATE. 1 or 2 marks a question; a wrong multiple-choice answer costs one third of its marks; no penalty for multiple-select or numerical questions; no partial credit (UNVERIFIED).",
    marks: { fromQuestion: [1, 2], fallback: 1 },
    penalty: { mcq: { fractionOfMarks: 1 / 3 }, msq: { flat: 0 }, nat: { flat: 0 } },
  },
};

// The marking rule for the exam a learner chose in Settings. Any exam without a rule of its own is marked as before.
const RULE_OF_EXAM = { GATE: "GATE", JEE: "JEE_MAIN" };
export const ruleIdFor = exam => (typeof exam === "string" && Object.hasOwn(RULE_OF_EXAM, exam) ? RULE_OF_EXAM[exam] : "generic");
export const ruleFor = exam => RULES[ruleIdFor(exam)];

const round = (n, places = 4) => Math.round(n * 10 ** places) / 10 ** places;
const isBlank = r => r === null || r === undefined || r === "" || (Array.isArray(r) && r.length === 0) || (typeof r === "number" && Number.isNaN(r));
const typeOf = q => (TYPES.includes(q?.type) ? q.type : "mcq");

// Marks a question is worth when answered correctly.
export function marksFor(rule, q) {
  const m = rule.marks; if (!m) return 0;
  if ("flat" in m) return m.flat;
  return m.fromQuestion.includes(q?.marks) ? q.marks : m.fallback;
}
const penaltyFor = (rule, type, marks) => {
  const p = rule.penalty?.[type]; if (!p) return 0;
  return "flat" in p ? p.flat : marks * p.fractionOfMarks;
};

// Is the response right? `tolerance` is the largest difference allowed for a numerical answer.
export function isCorrect(type, answer, response, tolerance = 0) {
  if (type === "mcq") return Number.isInteger(response) && response === answer;
  if (type === "msq") {
    if (!Array.isArray(response) || !Array.isArray(answer)) return false;
    const given = new Set(response), want = new Set(answer);
    return given.size === want.size && [...want].every(x => given.has(x)); // exactly the right set: no partial credit
  }
  if (type === "nat") {
    const x = typeof response === "string" ? (response.trim() === "" ? NaN : Number(response)) : response;
    return typeof x === "number" && Number.isFinite(x) && Number.isFinite(answer) && Math.abs(x - answer) <= tolerance;
  }
  return false;
}

// One question. Returns { outcome: "correct" | "wrong" | "unattempted", marks, penalty, net }; marks and penalty are never negative.
// For the generic rule, `certainty` (1 to 3) decides the marks and the cost of a wrong answer.
export function scoreQuestion(rule, q, response, { tolerance = 0.01, certainty = 0 } = {}) {
  const type = typeOf(q);
  if (isBlank(response)) return { outcome: "unattempted", marks: 0, penalty: 0, net: 0 };
  const right = isCorrect(type, q.answer, response, tolerance);
  if (rule.certainty) {
    if (![1, 2, 3].includes(certainty)) return { outcome: right ? "correct" : "wrong", marks: 0, penalty: 0, net: 0 }; // no confidence stated: no certainty marks either way
    const level = certainty;
    if (right) { const v = rule.certainty.right[level]; return { outcome: "correct", marks: v, penalty: 0, net: v }; }
    const cost = 0 - rule.certainty.wrong[level]; return { outcome: "wrong", marks: 0, penalty: cost, net: 0 - cost };
  }
  const marks = marksFor(rule, q);
  if (right) return { outcome: "correct", marks, penalty: 0, net: round(marks) };
  const penalty = round(penaltyFor(rule, type, marks));
  return { outcome: "wrong", marks: 0, penalty, net: round(0 - penalty) };
}

// A paper: items are { q, response, certainty }. Returns every question's result and the totals.
export function scoreTest(rule, items, opts = {}) {
  const questions = items.map(it => ({ ...scoreQuestion(rule, it.q, it.response, { ...opts, certainty: it.certainty }), type: typeOf(it.q) }));
  const sum = k => round(questions.reduce((s, x) => s + x[k], 0));
  const maxMarks = rule.certainty ? questions.length * 3 : round(items.reduce((s, it) => s + marksFor(rule, it.q), 0));
  return {
    rule: rule.id, questions, marks: sum("marks"), penalty: sum("penalty"), net: sum("net"), maxMarks,
    correct: questions.filter(x => x.outcome === "correct").length, wrong: questions.filter(x => x.outcome === "wrong").length, unattempted: questions.filter(x => x.outcome === "unattempted").length,
  };
}
