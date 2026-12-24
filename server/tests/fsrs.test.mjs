import test from "node:test"; import assert from "node:assert/strict";
import { Rating } from "ts-fsrs";
import { RATING_OF, validGrade } from "../study/fsrs.js";

test("the four grades map to the four FSRS ratings", () => {
  assert.deepEqual([0, 1, 2, 3].map(g => RATING_OF[g]), [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]);
});

test("only 0 to 3 are valid grades", () => {
  for (const g of [0, 1, 2, 3]) assert.equal(validGrade(g), true, String(g));
  for (const g of [-1, 4, 9, 1.5, "1", null, undefined, NaN, {}, [], "constructor", true]) assert.equal(validGrade(g), false, String(g));
});

import { RETENTION, retentionFor, schedulerFor } from "../study/fsrs.js";
import { default_request_retention, createEmptyCard } from "ts-fsrs";
const NOW = Date.parse("2026-12-11T00:00:00Z"), inDays = d => new Date(NOW + d * 864e5);

test("the base retention is the library default", () => { assert.equal(RETENTION.base, default_request_retention); assert.equal(RETENTION.exam, 0.95); assert.equal(RETENTION.rampDays, 30); });

test("retention is the default when the exam is far off or has no date", () => {
  for (const d of [30, 31, 90, 400]) assert.equal(retentionFor(inDays(d), NOW), RETENTION.base, `${d} days`);
  for (const bad of [undefined, null, "", "not a date", NaN, {}]) assert.equal(retentionFor(bad, NOW), RETENTION.base, String(bad));
  assert.equal(retentionFor(inDays(10), NaN), RETENTION.base, "an unreadable clock");
});

test("retention rises in a straight line over the last thirty days, to 0.95 at the exam", () => {
  const at = d => retentionFor(inDays(d), NOW);
  assert.equal(at(15), 0.925); assert.equal(at(0), 0.95); assert.equal(at(-3), 0.95, "after the exam it stays at the top");
  assert.equal(at(29), 0.9017); assert.equal(at(1), 0.9483);
  const days = Array.from({ length: 31 }, (_, k) => 30 - k).map(at);
  for (let k = 1; k < days.length; k++) assert.ok(days[k] >= days[k - 1], "never falls as the exam nears");
  const steps = days.slice(1).map((v, k) => Math.round((v - days[k]) * 1e4)); assert.ok(Math.max(...steps) - Math.min(...steps) <= 1, "equal steps, apart from rounding");
});

test("a date string and a Date give the same retention, and a fraction of a day counts", () => {
  assert.equal(retentionFor("2026-12-26T00:00:00Z", NOW), retentionFor(inDays(15), NOW));
  assert.equal(retentionFor(new Date(NOW + 12 * 36e5), NOW), 0.9492); // half a day left
});

test("a higher retention schedules the same card sooner", () => {
  const card = createEmptyCard(new Date(NOW)); const after = r => { const first = schedulerFor(r).next(card, new Date(NOW), RATING_OF[2]).card; return schedulerFor(r).next(first, new Date(+new Date(first.due)), RATING_OF[2]).card.scheduled_days; };
  assert.ok(after(0.95) < after(0.9), `${after(0.95)} days at 0.95, ${after(0.9)} days at 0.9`);
  assert.equal(schedulerFor(0.9), schedulerFor(0.9), "one scheduler for each retention");
});
