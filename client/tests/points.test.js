import test from "node:test"; import assert from "node:assert/strict";
import { cleanPoint, cleanPoints } from "../src/lib/points.js";
test("leading dashes and bullets are removed", () => {
  assert.equal(cleanPoint("– Time quantum"), "Time quantum");
  assert.equal(cleanPoint("—Paging"), "Paging");
  assert.equal(cleanPoint("- Segmentation"), "Segmentation");
  assert.equal(cleanPoint("• Deadlock"), "Deadlock");
});
test("dashes inside a point, and hyphenated words, are kept", () => {
  assert.equal(cleanPoint("Round-robin scheduling"), "Round-robin scheduling");
  assert.equal(cleanPoint("Time quantum – the slice"), "Time quantum – the slice");
  assert.equal(cleanPoint("-5 marks"), "-5 marks");
});
test("empty points are dropped", () => {
  assert.deepEqual(cleanPoints(["– ", "Paging", null, undefined]), ["Paging"]);
  assert.deepEqual(cleanPoints(undefined), []);
});
