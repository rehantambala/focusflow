import test from "node:test"; import assert from "node:assert/strict";
import { analyse, unitsByName } from "../study/analyst.js";

const now = new Date("2026-12-12T00:00:00Z"), ago = d => new Date(+now - d * 864e5).toISOString();
const a = (topic, right, certainty = 1, days = 0) => ({ topic, right, certainty, at: ago(days) });

test("counts, confident errors and recency-weighted accuracy", () => {
  const { topics } = analyse([a("Optics", true, 2, 14), a("optics ", false, 3), a("Optics", false, 2)], now);
  assert.deepEqual(topics, [{ id: "Optics", attempts: 3, correct: 1, confidentErrors: 1, mistakes: {}, accuracy: 0.2 }]); // 0.5 / 2.5: only certainty 3 and wrong is a confident error
});

test("a topic is weak only with three answers and recent accuracy under 0.6; the worst comes first", () => {
  const rows = [a("A", false), a("A", false), a("B", false), a("B", false), a("B", true), a("C", false), a("C", true), a("C", true), a("D", false), a("D", false), a("D", false, 3),
    a("E", false, 1, 60), a("E", false, 1, 60), a("E", true), a("E", true)];
  const { weak } = analyse(rows, now);
  assert.deepEqual(weak.map(t => t.id), ["D", "B"]); // A has two answers; C is 0.667; E's old errors have faded
  assert.equal(weak[0].confidentErrors, 1);
});

test("tagged cards gather their topics under one syllabus unit", () => {
  const decks = [{ cards: [{ topic: "Lenses", topicId: "u1" }, { topic: "Lenses", topicId: "u1" }, { topic: "Lenses", topicId: "u2" }, { topic: "Mirrors", topicId: "u1" }, { topic: "Sound", topicId: "gone" }] }];
  const of = unitsByName(decks, new Set(["u1", "u2"]));
  assert.deepEqual([of("lenses"), of("Mirrors"), of("Sound"), of("Heat")], ["u1", "u1", undefined, undefined]);
  const { topics } = analyse([a("Lenses", true), a("Mirrors", false), a("Heat", true)], now, of);
  assert.deepEqual(topics.map(t => [t.id, t.attempts]), [["u1", 2], ["Heat", 1]]);
});

test("nothing stored gives nothing, and an answer without a topic or date is safe", () => {
  assert.deepEqual(analyse([], now), { topics: [], weak: [] });
  assert.equal(analyse([{ topic: "", right: true }, { topic: "T", right: true }], now).topics[0].accuracy, 1);
});
