import test from "node:test"; import assert from "node:assert/strict";
import { travelled } from "../src/lib/road.js";
test("the share is the days since the first plan over the days from it to the exam", () => {
  assert.equal(travelled("2026-12-01", "2026-12-31", "2026-12-01"), 0); assert.equal(travelled("2026-12-01", "2026-12-31", "2026-12-16"), .5); assert.equal(travelled("2026-12-01", "2026-12-31", "2026-12-31"), 1);
  assert.equal(travelled("2026-12-01", "2027-03-01T00:00:00.000Z", "2027-01-15"), .5, "the exam date as the API sends it, across a year end");
});
test("no road without both ends, after the exam, or from a date that cannot be read", () => {
  for (const a of [[null, "2026-12-31", "2026-12-16"], ["2026-12-01", undefined, "2026-12-16"], ["2026-12-01", "2026-12-31", "2027-01-01"], ["soon", "2026-12-31", "2026-12-16"]]) assert.equal(travelled(...a), null, String(a));
});
test("a start on or after today, and an exam on the first day, stay between 0 and 1", () => { assert.equal(travelled("2026-12-20", "2026-12-31", "2026-12-16"), 0); assert.equal(travelled("2026-12-16", "2026-12-16", "2026-12-16"), 1); });
