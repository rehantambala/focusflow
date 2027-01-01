// Marking rules as data, and a pure scorer. Nothing here reads a database or the network.
//
// Sources:
//  - JEE Main: verified against the NTA Information Bulletin 2027, section 2.4, pp. 16-17: +4 for a correct answer, -1 for an incorrect one
//    in Section A and in Section B, 0 if unanswered.
//  - GATE: verified against https://gate2027.iitm.ac.in/question_paper_pattern: a wrong MCQ costs 1/3 on a 1-mark question and 2/3 on a
//    2-mark question; no penalty for MSQ or NAT; no partial marking in MSQ.
//  - generic: the app's own certainty marking, unchanged from before exam rules existed.
//
// Question types: "mcq" (one option, `answer` is its index), "msq" (several options, `answer` is a list of indices, an exact match is needed)
// and "nat" (a number, `answer` is a range {min, max}, both ends included, as official GATE keys give it; a single number means min equals max).

export const TYPES = ["mcq", "msq", "nat"];

// Exam patterns as data. `wrong` is what a wrong answer adds, so it is negative or zero. null means not published or UNVERIFIED.
// `partial` says whether partial credit is given. University semester and Other have no fixed profile: the student supplies the scheme later.
const section = (subject, type, count, correct, wrong, compulsory, more = {}) => ({ subject, type, count, correct, wrong, compulsory, ...more });
const source = url => ({ url, retrieved: "2026-12-22" });
export const PROFILES = {
  JEE_MAIN: {
    body: "NTA", year: 2027, mode: "CBT", durationMin: 180, totalMarks: 300, partial: false, verified: true,
    sections: ["Mathematics", "Physics", "Chemistry"].flatMap(s => [section(s, "mcq", 20, 4, -1, null), section(s, "nat", 5, 4, -1, null)]),
    source: source("https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2026/10/202610241890224107.pdf"), // para 2.4
    dates: ["2027-01-20/2027-01-24", "2027-01-28", "2027-04-02/2027-04-07"],
  },
  // The CS paper: 65 questions. A section's `wrong` is for a wrong multiple-choice answer; multiple-select and numerical answers lose nothing.
  GATE: {
    body: "IIT Madras", year: 2027, mode: "CBT", durationMin: 180, totalMarks: 100, questions: 65, partial: false, verified: true,
    sections: [section("General Aptitude", null, 5, 1, -1 / 3, null, { marks: 5 }), section("General Aptitude", null, 5, 2, -2 / 3, null, { marks: 10 }),
      section("Engineering Mathematics", null, null, null, null, null, { marks: 13 }), section("Computer Science", null, null, null, null, null, { marks: 72 })],
    source: source("https://gate2027.iitm.ac.in/static/doc/IB/GATE2027-IB.pdf"), // sections 7.2.1 and 7.3
  },
  // The 2026 pattern: there is no 2027 bulletin.
  NEET: {
    body: "NTA", year: 2027, mode: "pen and paper", durationMin: 180, totalMarks: 720, partial: false, verified: false,
    sections: [["Physics", 45], ["Chemistry", 45], ["Biology", 90]].map(([s, n]) => section(s, "mcq", n, 4, -1, true)),
    source: source("https://cdnbbsr.s3waas.gov.in/s37bc1ec1d9c3426357e69acd5bf320061/uploads/2026/02/202602081576322299.pdf"), // chapter 4
  },
  // The pattern changes every year and is not yet published.
  JEE_ADVANCED: { body: "IIT Delhi", year: 2027, mode: null, durationMin: null, totalMarks: null, sections: null, partial: null, source: null, verified: false, dates: ["2027-05-23"] },
};
const [jee] = PROFILES.JEE_MAIN.sections, [neet] = PROFILES.NEET.sections, [ga1, ga2] = PROFILES.GATE.sections;
const flat = s => { const p = { flat: -s.wrong }; return { marks: { flat: s.correct }, penalty: { mcq: p, msq: p, nat: p } }; }; // a type the paper does not set follows mcq, so that the scorer is total

export const RULES = {
  generic: {
    id: "generic", label: "Certainty marking",
    line: "Marking: certainty marks. A right answer earns 1, 2 or 3 by how sure you were; a wrong one costs 0, 2 or 6. An answer without a stated certainty earns or costs nothing.",
    certainty: { right: { 1: 1, 2: 2, 3: 3 }, wrong: { 1: 0, 2: -2, 3: -6 } },
  },
  JEE_MAIN: {
    id: "JEE_MAIN", label: "JEE Main",
    line: "Marking: JEE Main. +4 for a correct answer, -1 for a wrong multiple-choice or numerical answer, 0 if unattempted.",
    ...flat(jee),
  },
  // Marking and length only, taken from the 2026 pattern. No NEET syllabus file is shipped: there is no official 2027 document to take it from.
  NEET: {
    id: "NEET", label: "NEET",
    line: "Marking: NEET, provisional. +4 for a correct answer, -1 for an incorrect one, 0 if unanswered; the full paper has 180 questions. 2026 pattern; the 2027 bulletin has not been published.",
    ...flat(neet),
    questions: PROFILES.NEET.sections.reduce((n, s) => n + s.count, 0), provisional: true, note: "2026 pattern; the 2027 bulletin has not been published",
  },
  GATE: {
    id: "GATE", label: "GATE",
    line: "Marking: GATE. 1 or 2 marks a question; a wrong multiple-choice answer costs one third of its marks; no penalty for multiple-select or numerical questions; no partial credit.",
    marks: { fromQuestion: [ga1.correct, ga2.correct], fallback: ga1.correct },
    penalty: { mcq: { fractionOfMarks: -ga1.wrong / ga1.correct }, msq: { flat: 0 }, nat: { flat: 0 } },
  },
};

// The marking rule for the exam a learner chose in Settings. Any exam without a rule of its own is marked as before.
const RULE_OF_EXAM = { GATE: "GATE", JEE: "JEE_MAIN", NEET: "NEET" };
export const ruleIdFor = exam => (typeof exam === "string" && Object.hasOwn(RULE_OF_EXAM, exam) ? RULE_OF_EXAM[exam] : "generic");
export const ruleFor = exam => RULES[ruleIdFor(exam)];

// The kinds of question the exam sets, read from its sections, and how many of each where every section names its kind. A section that names none holds every kind. known: false where the app holds no pattern.
export function kindsOf(exam) {
  const sections = PROFILES[ruleIdFor(exam)]?.sections; if (!sections?.length) return { kinds: TYPES, counts: null, known: false };
  if (sections.some(s => !s.type)) return { kinds: TYPES, counts: null, known: true };
  const counts = {}; for (const s of sections) counts[s.type] = (counts[s.type] || 0) + s.count;
  return { kinds: TYPES.filter(k => counts[k]), counts, known: true };
}

// One exam in a few figures, for the list it is chosen from: its kinds, what a right answer earns, and what a wrong one loses, as marks or as a part of the question's own.
export function examLine(exam) {
  const { kinds, known } = kindsOf(exam), rule = ruleFor(exam); if (!known || !rule.marks) return { exam, known: false };
  const lost = rule.penalty.mcq, part = lost.fractionOfMarks;
  return { exam, known: true, kinds, right: rule.marks.fromQuestion || [rule.marks.flat], ...(part ? { part: `1/${Math.round(1 / part)}` } : { wrong: -lost.flat }), ...(rule.provisional && { provisional: true }) };
}

// How long a paper of n questions lasts, in minutes: the exam's own time for its full length, and the same time for each question, rounded up to a minute, for a shorter one.
// Null when the profile of the exam gives no time or no number of questions.
export function paperMinutes(exam, n) {
  const p = PROFILES[ruleIdFor(exam)], full = p?.questions ?? p?.sections?.reduce((s, x) => s + (x.count ?? NaN), 0);
  if (!p?.durationMin || !(full > 0) || !(n > 0)) return null;
  return n >= full ? p.durationMin : Math.ceil((p.durationMin * n) / full);
}

// Every amount is a whole number of thirds. Adding thirds as integers and dividing once leaves no floating error.
const thirds = n => Math.round(n * 3);
export const exactSum = values => values.reduce((s, n) => s + thirds(n), 0) / 3;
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

// A numerical key as a range, or null if it is not one. A single number is the range from itself to itself.
export function natKey(answer) {
  const { min, max } = typeof answer === "number" ? { min: answer, max: answer } : answer || {};
  return Number.isFinite(min) && Number.isFinite(max) && min <= max ? { min, max } : null;
}

export function isCorrect(type, answer, response) {
  if (type === "mcq") return Number.isInteger(response) && response === answer;
  if (type === "msq") {
    if (!Array.isArray(response) || !Array.isArray(answer)) return false;
    const given = new Set(response), want = new Set(answer);
    return given.size === want.size && [...want].every(x => given.has(x)); // exactly the right set: no partial credit
  }
  if (type === "nat") {
    const x = typeof response === "string" ? (response.trim() === "" ? NaN : Number(response)) : response;
    const key = natKey(answer);
    return key !== null && typeof x === "number" && x >= key.min && x <= key.max;
  }
  return false;
}

// One question. Returns { outcome: "correct" | "wrong" | "unattempted", marks, penalty, net }; marks and penalty are never negative.
// For the generic rule, `certainty` (1 to 3) decides the marks and the cost of a wrong answer.
export function scoreQuestion(rule, q, response, { certainty = 0 } = {}) {
  const type = typeOf(q);
  if (isBlank(response)) return { outcome: "unattempted", marks: 0, penalty: 0, net: 0 };
  const right = isCorrect(type, q.answer, response);
  if (rule.certainty) {
    if (![1, 2, 3].includes(certainty)) return { outcome: right ? "correct" : "wrong", marks: 0, penalty: 0, net: 0 }; // no confidence stated: no certainty marks either way
    const level = certainty;
    if (right) { const v = rule.certainty.right[level]; return { outcome: "correct", marks: v, penalty: 0, net: v }; }
    const cost = 0 - rule.certainty.wrong[level]; return { outcome: "wrong", marks: 0, penalty: cost, net: 0 - cost };
  }
  const marks = marksFor(rule, q);
  if (right) return { outcome: "correct", marks, penalty: 0, net: marks };
  const penalty = thirds(penaltyFor(rule, type, marks)) / 3;
  return { outcome: "wrong", marks: 0, penalty, net: 0 - penalty };
}

// A paper: items are { q, response, certainty }. Returns every question's result and the totals.
export function scoreTest(rule, items) {
  const questions = items.map(it => ({ ...scoreQuestion(rule, it.q, it.response, { certainty: it.certainty }), type: typeOf(it.q) }));
  const sum = k => exactSum(questions.map(x => x[k]));
  const maxMarks = rule.certainty ? questions.length * 3 : exactSum(items.map(it => marksFor(rule, it.q)));
  return {
    rule: rule.id, questions, marks: sum("marks"), penalty: sum("penalty"), net: sum("net"), maxMarks,
    correct: questions.filter(x => x.outcome === "correct").length, wrong: questions.filter(x => x.outcome === "wrong").length, unattempted: questions.filter(x => x.outcome === "unattempted").length,
  };
}
