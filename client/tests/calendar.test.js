import test from "node:test"; import assert from "node:assert/strict";
import { addMonths, clamp, formatDmy, inRange, keyTarget, maxDefault, monthGrid, names, parseDmy, stepTime } from "../src/lib/calendar.js";

test("a typed date is read as day, month, year, and impossible days are refused", () => {
  assert.equal(parseDmy("05/03/2027"), "2027-03-05"); assert.equal(parseDmy(" 5-3-2027 "), "2027-03-05"); assert.equal(parseDmy("29/02/2028"), "2028-02-29");
  for (const bad of ["29/02/2027", "31/04/2027", "03/13/2027", "2027-03-05", "5/3/27", "", "soon"]) assert.equal(parseDmy(bad), "", bad);
  assert.equal(formatDmy("2027-03-05"), "05/03/2027"); assert.equal(formatDmy(""), "");
});

test("months keep the day where they can, and the latest default is five years ahead", () => {
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28"); assert.equal(addMonths("2027-12-15", 1), "2028-01-15"); assert.equal(addMonths("2027-01-15", -1), "2026-12-15");
  assert.equal(maxDefault("2028-02-29"), "2033-02-28"); assert.equal(maxDefault("2026-12-12"), "2031-12-12");
});

test("the month is laid out in weeks that start on Monday", () => {
  const grid = monthGrid("2026-12-12");
  assert.ok(grid.every(w => w.length === 7)); assert.deepEqual(grid[0], [null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  assert.equal(grid.flat().filter(Boolean).length, 31);
});

test("arrows move by day and week, Home and End by week, Page keys by month", () => {
  const at = "2026-12-16"; // a Wednesday
  assert.deepEqual(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].map(k => keyTarget(at, k)),
    ["2026-12-15", "2026-12-17", "2026-12-09", "2026-12-23", "2026-12-14", "2026-12-20", "2026-11-16", "2027-01-16"]);
  assert.equal(keyTarget(at, "PageDown", true), "2027-12-16"); assert.equal(keyTarget(at, "a"), null);
});

test("dates are held to the allowed range", () => {
  assert.equal(clamp("2026-01-01", "2026-12-12", "2031-12-12"), "2026-12-12"); assert.ok(!inRange("2031-12-13", "2026-12-12", "2031-12-12"));
});

test("the time steppers wrap round", () => {
  assert.equal(stepTime("23:55", "hour", 1), "00:55"); assert.equal(stepTime("09:55", "minute", 1), "09:00"); assert.equal(stepTime("00:00", "minute", -1), "00:55");
});

test("month and weekday names follow the learner's language", () => {
  assert.match(names("English").month("2026-12-01"), /December/); assert.match(names("Hindi").month("2026-12-01"), /[ऀ-ॿ]/); assert.match(names("Telugu").weekdays[0].long, /[ఀ-౿]/);
  assert.equal(names("English").weekdays.length, 7); assert.equal(names("Klingon").locale, "en-IN");
});
