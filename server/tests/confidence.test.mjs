import test from "node:test"; import assert from "node:assert/strict";
import { confidenceSummary, isLevel } from "../study/confidence.js";

const NOW = Date.parse("2026-12-11T12:00:00Z"), ago = d => new Date(NOW - d * 864e5);
const row = (certainty, right, d = 1) => ({ certainty, right, at: ago(d) });

test("only the three levels count as a stated confidence", () => {
  for (const c of [1, 2, 3]) assert.equal(isLevel(c), true);
  for (const c of [0, 4, -1, 1.5, "2", null, undefined, NaN]) assert.equal(isLevel(c), false, String(c));
});

test("high-confidence misses are counted from real attempts in the last seven days", () => {
  const rows = [row(3, false), row(3, false, 6), row(3, true), row(2, false), row(1, false), row(3, false, 8), row(3, false, 30)];
  assert.deepEqual(confidenceSummary(rows, NOW), { days: 7, answers: 5, stated: 5, notStated: 0, certainMisses: 2, sureMisses: 3 });
});

test("an answer given without a confidence is counted as such and is never a miss at a level", () => {
  const rows = [row(0, false), row(0, true), row(undefined, false), row(3, false)];
  assert.deepEqual(confidenceSummary(rows, NOW), { days: 7, answers: 4, stated: 1, notStated: 3, certainMisses: 1, sureMisses: 1 });
});

test("no attempts give zeros, not invented figures", () => {
  assert.deepEqual(confidenceSummary([], NOW), { days: 7, answers: 0, stated: 0, notStated: 0, certainMisses: 0, sureMisses: 0 });
});

test("the window excludes the future and anything older than the window, and ignores unreadable rows", () => {
  const rows = [{ certainty: 3, right: false, at: new Date(NOW + 864e5) }, { certainty: 3, right: false, at: ago(7.01) }, { certainty: 3, right: false }, null, { certainty: 3, right: false, at: "not a date" }, row(3, false, 6.99)];
  assert.equal(confidenceSummary(rows, NOW).certainMisses, 1);
  assert.equal(confidenceSummary(rows, NOW, 30).certainMisses, 2);
});
