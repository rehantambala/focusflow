import assert from "node:assert/strict"; import { progressLine, groupLines, routesLine, PAUSED_LINE, resetLine, allowanceLine, fmt, mark, GRADES, recalled, summarise, byTopic, calibrationLines, signed, sessionShape, whyToday, verdictFlag, letter, ERROR_TYPES, mistakeLine, LENGTHS, workFirst, planKey, hasReadyMaterial, confidenceLine, retryLine, failureLine, retryLabel, stoppedBySetup, tooBig, readingLine, coverageLine, sourceLine, answered, judge, answerText } from "../src/lib/session.js";
assert.deepEqual([1, 2, 3].map(l => mark(l, true)), [1, 2, 3]); assert.deepEqual([1, 2, 3].map(l => mark(l, false)), [0, -2, -6]);
assert.deepEqual(GRADES.map(g => g.grade), [0, 1, 2, 3]); assert.deepEqual(GRADES.map(g => g.label), ["Again", "Hard", "Good", "Easy"]); assert.deepEqual([0, 1, 2, 3].map(recalled), [false, true, true, true]);
const log = [{ topic: "A", level: 3, right: true }, { topic: "A", level: 3, right: false }, { topic: "B", level: 1, right: false }, { topic: "B", level: 2, right: true }];
const s = summarise(log); assert.equal(s.score, 3 - 6 + 0 + 2); assert.equal(s.right, 2); assert.equal(s.confidentWrong, 1);
assert.deepEqual(byTopic(log), [{ topic: "A", correct: 1, total: 2, confidentWrong: 1 }, { topic: "B", correct: 1, total: 2, confidentWrong: 0 }]);
assert.deepEqual(calibrationLines(s.by), ["Guessing: 0 of 1 right", "Fairly sure: 1 of 1 right", "Certain: 1 of 2 right"]);
assert.equal(signed(-6), "\u22126"); assert.equal(signed(0), "0"); assert.equal(signed(2), "+2");
assert.equal(fmt(-36), "\u221236"); assert.equal(fmt(5), "5");

// Session size follows the server: cards 0.8 minute, questions 2 minutes
assert.deepEqual(sessionShape(25), { cards: 12, questions: 7 }); assert.deepEqual(sessionShape(10), { cards: 5, questions: 3 }); assert.deepEqual(sessionShape(25, "recall"), { cards: 31, questions: 0 }); assert.deepEqual(LENGTHS, [10, 15, 25, 40]);
// The reason line comes from data, and never counts what was missed
assert.match(whyToday({ returning: 2, dueCount: 9 }), /^2 answers you were sure about were incorrect\. They return today\.$/);
assert.match(whyToday({ returning: 1 }), /^1 answer you were sure about was incorrect\. It returns today\.$/);
assert.match(whyToday({ dueCount: 14, mixed: 3 }), /14 cards are due for review today\. The questions mix topics/); assert.match(whyToday({ dueCount: 1, mixed: 0 }), /^1 card is due/);
assert.doesNotMatch(whyToday({ dueCount: 5, mixed: 3, mode: "recall" }), /mix topics/); assert.match(whyToday({ mixed: 4 }), /No cards are due/); assert.equal(whyToday({}), "Nothing is due today.");
assert.doesNotMatch(whyToday({ dueCount: 40 }), /overdue|missed|behind/i);
// Suggested error type
assert.equal(verdictFlag(3, false), "Certain, and incorrect"); assert.equal(verdictFlag(2, true), "Fairly sure, and correct"); assert.equal(letter(0), "A"); assert.equal(letter(3), "D");
// Work on these first: weak topics only, with enough answers, weakest first
{ const r = (topic, correct, total) => ({ topic, correct, total });
  assert.deepEqual(workFirst([r("A", 3, 3), r("B", 1, 3), r("C", 0, 2), r("D", 2, 4), r("E", 4, 5), r("F", 0, 3)]).map(x => x.topic), ["F", "B", "D"]);
  assert.deepEqual(workFirst([r("A", 3, 3), r("B", 4, 5)]), []); assert.deepEqual(workFirst([r("C", 0, 2)]), []); assert.equal(workFirst([r("A", 1, 5), r("B", 1, 4), r("C", 1, 3), r("D", 0, 3)]).length, 3); }
// A rebuilt timetable has a new key; a single day action does not
{ const day = (date, minutes, status) => ({ date, minutes, status }), plan = (extra = {}) => ({ source: "starter", weakTopics: [], days: [day("2026-12-11", 40), day("2026-12-12", 30)], ...extra });
  assert.equal(planKey(null), ""); assert.equal(planKey({ days: [] }), ""); assert.equal(planKey(plan()), planKey(plan()));
  const moved = plan(); moved.days[0] = day("2026-12-11", 20, "short"); assert.equal(planKey(moved), planKey(plan()));
  assert.notEqual(planKey(plan({ source: "agents" })), planKey(plan())); assert.notEqual(planKey(plan({ weakTopics: [{ topic: "A" }] })), planKey(plan()));
  assert.notEqual(planKey(plan({ days: [day("2026-12-11", 40)] })), planKey(plan())); }
assert.equal(hasReadyMaterial([]), false); assert.equal(hasReadyMaterial(null), false); assert.equal(hasReadyMaterial([{ status: "failed" }, { status: "processing" }]), false); assert.equal(hasReadyMaterial([{ status: "failed" }, { status: "ready" }]), true);
console.log("session tests passed");

// A skipped confidence earns and costs nothing, and is counted as skipped.
assert.equal(mark(0, true), 0); assert.equal(mark(0, false), 0); assert.equal(mark(3, false), -6);
{ const sm = summarise([{ level: 0, right: false }, { level: 0, right: true }, { level: 3, right: true }, { level: 2, right: false }]);
  assert.deepEqual([sm.score, sm.skipped, sm.right, sm.total, sm.confidentWrong], [1, 2, 2, 4, 1]); assert.equal(sm.by.reduce((a, b) => a + b.n, 0), 2); } // the levels count only stated answers
assert.deepEqual(byTopic([{ topic: "T", level: 0, right: false }]), [{ topic: "T", correct: 0, total: 1, confidentWrong: 0 }]);

// The confidence line states only the figures it is given.
assert.equal(confidenceLine({ days: 7, answers: 12, stated: 10, certainMisses: 2, sureMisses: 5 }), "In the last 7 days you stated how sure you were on 10 answers of 12. 2 answers you marked “Certain” were incorrect. Counting “Fairly sure” as well, 5 answers were incorrect.");
assert.equal(confidenceLine({ days: 7, answers: 1, stated: 1, certainMisses: 1, sureMisses: 1 }), "In the last 7 days you stated how sure you were on 1 answer of 1. 1 answer you marked “Certain” was incorrect.");
assert.equal(confidenceLine({ days: 7, answers: 3, stated: 3, certainMisses: 0, sureMisses: 0 }), "In the last 7 days you stated how sure you were on 3 answers of 3. None of the answers you marked “Certain” was incorrect.");


// The retry line states the attempt.
assert.equal(retryLine({ attempt: 3, of: 8 }), "The model is busy: retrying, attempt 3 of 8."); assert.equal(retryLine({ queued: 2 }), "Queued, 2 ahead."); assert.equal(retryLine({ queued: 0 }), "Queued, next in line.");
assert.equal(tooBig({ size: 50 * 1048576 }), ""); assert.match(tooBig({ size: 50 * 1048576 + 1 }), /larger than 50 MB/);
// A failed file: only one that cannot be read, or is empty, is blamed.
assert.equal(failureLine({ cause: "busy", error: "anything" }), "The study agents did not answer in time. Your file is kept. Try again in a few minutes.");
assert.equal(stoppedBySetup({ status: "failed", failure: { cause: "busy", last: { outcome: "empty" } } }), false);
assert.equal(failureLine({ cause: "not_configured", error: "anything" }), "Study agents are not set up correctly. This is not a problem with your file. Your file is kept.");
assert.match(failureLine({ cause: "file_problem", error: "That PDF is damaged." }), /^This file could not be processed\. Remove it/);
assert.equal(failureLine({ cause: "unknown", error: "A message of its own." }), "A message of its own."); assert.equal(failureLine(undefined), "This upload did not finish.");
assert.equal(readingLine({ page: 40, of: 180 }), "Reading page 40 of 180."); assert.equal(readingLine(null), "");
assert.equal(coverageLine({ unit: "page", covered: 39, total: 200, routes: { failed: 1 } }), "Read 39 of 200 pages. 1 could not be read. Try again reads only those.");
assert.equal(coverageLine({ unit: "page", covered: 4, total: 6, routes: { failed: 2 }, reasons: [{ n: 2, why: "took longer than 30 seconds" }] }), "Read 4 of 6 pages. 2 could not be read (page 2: took longer than 30 seconds, and others). Try again reads only those.");
assert.equal(routesLine({ unit: "page", routes: { local: 3, layout: 2, ocr: 1, model: 0, failed: 0 } }), "3 from the text, 2 with their layout, 1 by local text recognition."); assert.equal(routesLine({ unit: "page", routes: { local: 9 } }), ""); assert.equal(routesLine({ covered: 1, total: 2 }), "");
assert.equal(coverageLine({ unit: "slide", covered: 4, total: 4, routes: {} }), ""); assert.match(coverageLine({ covered: 1000, total: 2000 }), /first 1,000 of 2,000 characters, under an earlier limit/);
// The reported 24,784-character upload: a record from the old 24,000-character window, not a cut made now.
assert.doesNotMatch(coverageLine({ covered: 24000, total: 24784 }), /Split the file/); assert.equal(coverageLine({ unit: "part", covered: 9, total: 9, routes: {} }), "");
assert.equal(sourceLine({ unit: "page", page: 12 }), "From page 12"); assert.equal(sourceLine({ unit: "slide", page: 3 }), "From slide 3"); assert.match(sourceLine({ status: "unverified" }), /not confirmed/); assert.equal(sourceLine(undefined), "");
const msq = { type: "msq", answer: [0, 2] }, nat = { type: "nat", answer: { min: 9.7, max: 9.9 }, unit: "m/s^2" }, mcq = { answer: 1 };
assert.equal(judge(msq, [2, 0]), true); assert.equal(judge(msq, [0]), false); assert.equal(judge(msq, [0, 1, 2]), false); assert.equal(answered(msq, []), false);
assert.equal(judge(nat, "9.8"), true); assert.equal(judge(nat, "9.9"), true); assert.equal(judge(nat, "10"), false); assert.equal(answered(nat, ""), false); assert.equal(answered(nat, "-0.5"), true);
assert.equal(judge(mcq, 1), true); assert.equal(judge(mcq, null), false);
assert.equal(answerText(msq), "A and C"); assert.equal(answerText(nat), "9.7 to 9.9 m/s^2"); assert.equal(answerText(mcq), "B");
assert.deepEqual(ERROR_TYPES.map(e => e.id), ["did-not-know", "misread", "slip", "guess"]);
assert.equal(mistakeLine({ misread: 2, slip: 1, misconception: 1 }), "Misread the question: 2 · Careless slip: 1 · Other: 1");

// The allowance and the pause.
assert.equal(allowanceLine({ left: 12, total: 60 }), "AI allowance left today: 12 of 60"); assert.equal(allowanceLine(null), "");
assert.match(PAUSED_LINE, /^Paused: today's allowance for the study agents is used up\. This file will be retried after it resets\.$/);
assert.equal(resetLine("2026-12-13T18:30:00Z", "Asia/Kolkata", Date.UTC(2026, 11, 13, 10)), "Resets at 00:00 on 14 December.");
assert.equal(resetLine("2026-12-14T08:00:00Z", "Asia/Kolkata", Date.UTC(2026, 11, 14, 2)), "Resets at 13:30 today.");
assert.equal(resetLine(null), "");

assert.equal(progressLine({ done: 1, of: 3 }), "1 of 3 groups done. The rest are being written.");
const broken = { done: 1, of: 3, failed: [{ group: 2, from: 41, to: 80, error: "The model took too long to answer." }, { group: 3, from: 81, to: 100, error: "The model was not available." }] };
assert.equal(progressLine(broken), "1 of 3 groups done. Try again writes only the remaining groups."); assert.deepEqual(groupLines(broken, "page"), ["Group 2, pages 41 to 80: The model took too long to answer.", "Group 3, pages 81 to 100: The model was not available."]);
assert.equal(groupLines(broken, "slide")[0], "Group 2: The model took too long to answer."); assert.deepEqual(groupLines({ done: 3, of: 3 }, "page"), []);
assert.equal(progressLine({ done: 3, of: 3 }), ""); assert.equal(progressLine(undefined), "");

// The state of a file, its progress line and its next try. READY is never shown beside nothing read.
import { deckState, workingLine, nextTryLine, gapsLine, gapCostLine } from "../src/lib/session.js";
const made = { status: "ready", cards: [{}], mcqs: [{}], coverage: { total: 10, covered: 10, routes: { local: 10, failed: 0 } } };
assert.equal(deckState(made), "ready");
assert.equal(deckState({ ...made, coverage: { total: 10, covered: 8, routes: { local: 8, failed: 2 } } }), "gaps");
assert.equal(deckState({ ...made, progress: { done: 1, of: 3 } }), "gaps");
assert.equal(deckState({ ...made, coverage: { total: 10, covered: 0, routes: { failed: 10 } } }), "attention"); // never Ready beside "Read 0 of 10"
assert.equal(deckState({ ...made, cards: [], mcqs: [] }), "attention");
assert.deepEqual(["failed", "paused", "choose", "confirm", "stored"].map(status => deckState({ status })), ["attention", "paused", "choose", "choose", "working"]);
const began = Date.parse("2026-12-20T10:00:00Z");
assert.equal(workingLine({ startedAt: began }, began + 5_000), "Working for 0 s."); assert.equal(workingLine({ startedAt: began }, began + 25_000), "Working for 20 s.");
assert.notEqual(workingLine({ startedAt: began }, began + 20_000), workingLine({ startedAt: began }, began + 40_000)); // different within 20 seconds of each other
assert.equal(workingLine({ startedAt: began, now: { group: 3, groups: 9 } }, began + 95_000), "Writing group 3 of 9. Working for 1 min 30 s.");
assert.equal(nextTryLine("2026-12-20T13:30:00Z", "Asia/Kolkata", Date.parse("2026-12-20T05:00:00Z")), "The next try is at 19:00 today."); assert.equal(nextTryLine(null), "");
assert.equal(gapsLine({ pages: [4, 8, 11] }), "Pages not read: 4, 8, 11."); assert.equal(gapsLine({ pages: [] }), "");
assert.equal(gapCostLine({ total: 3 }), "Reading these again needs about 3 model calls. Nothing is sent until you confirm.");
// A setup failure can be checked again on the stored file or text; other failures keep their own offer.
assert.equal(retryLabel({ status: "failed", ext: "pdf", failure: { cause: "not_configured" } }), "Check again"); assert.equal(retryLabel({ status: "failed", failure: { cause: "not_configured" } }), "Check again");
assert.equal(retryLabel({ status: "failed", ext: "pdf", failure: { cause: "busy" } }), "Try again"); assert.equal(retryLabel({ status: "failed", failure: { cause: "unknown" } }), ""); assert.equal(retryLabel({ status: "ready" }), "");
assert.equal(stoppedBySetup({ progress: { failed: [{ error: "The study agents are not set up correctly." }] } }), true); assert.equal(stoppedBySetup({ failure: { cause: "busy" } }), false);
// Certainty-based marking: the break-even points come from the marks, for these marks and for any others.
{ const { breakEven, certainCost, mostMarks } = await import("../src/lib/session.js"), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} is ${b}`);
  near(breakEven(3), 4 / 5); near(breakEven(2), 2 / 3); assert.equal(breakEven(1), null);
  const other = { 1: [1, 0], 2: [3, -1], 4: [5, -7] }; near(breakEven(2, other), 1 / 3); near(breakEven(4, other), 6 / 8); assert.equal(breakEven(3, other), null);
  assert.equal(mostMarks(10), 30); assert.equal(certainCost([{ level: 3, right: true }, { level: 2, right: false }]), null); assert.deepEqual(certainCost([{ level: 3, right: false }, { level: 3, right: true }]), { n: 1, cost: 6, without: 3 }); }
// A topic is the learner's own text: one named after a part of every object is counted like any other, and changes no other object.
assert.deepEqual(byTopic(["__proto__", "constructor", "__proto__"].map(topic => ({ topic, level: 3, right: false }))), [{ topic: "__proto__", correct: 0, total: 2, confidentWrong: 2 }, { topic: "constructor", correct: 0, total: 1, confidentWrong: 1 }]);
assert.deepEqual([{}.total, {}.confidentWrong], [undefined, undefined]);
