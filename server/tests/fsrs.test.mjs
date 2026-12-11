import test from "node:test"; import assert from "node:assert/strict";
import { Rating } from "ts-fsrs";
import { RATING_OF, validGrade } from "../fsrs.js";

test("the four grades map to the four FSRS ratings", () => {
  assert.deepEqual([0, 1, 2, 3].map(g => RATING_OF[g]), [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]);
});

test("only 0 to 3 are valid grades", () => {
  for (const g of [0, 1, 2, 3]) assert.equal(validGrade(g), true, String(g));
  for (const g of [-1, 4, 9, 1.5, "1", null, undefined, NaN, {}, [], "constructor", true]) assert.equal(validGrade(g), false, String(g));
});
