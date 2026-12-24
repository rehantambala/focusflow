import test from "node:test"; import assert from "node:assert/strict"; import { execFile } from "node:child_process"; import { promisify } from "node:util";
import { roomCodes } from "../core/roomcodes.js";

const HOUR = 3600e3;
const registry = (max = 10) => { const clock = { t: 0 }, busy = new Set(); return { clock, busy, codes: roomCodes({ max, occupied: c => busy.has(c), now: () => clock.t }) }; };

test("pruning drops an empty room once it is over an hour old, and keeps an occupied one", () => {
  const { clock, busy, codes } = registry(); codes.add("empty", ""); codes.add("busy", ""); busy.add("busy");
  clock.t = HOUR; codes.prune(); assert.equal(codes.size, 2, "not yet over an hour");
  clock.t = HOUR + 1; codes.prune(); assert.deepEqual([codes.has("empty"), codes.has("busy")], [false, true]);
});

test("an hour is counted from when the room emptied, not from when it was made", () => {
  const { clock, busy, codes } = registry(); codes.add("a", ""); codes.joined("a"); busy.add("a");
  clock.t = 3 * HOUR; busy.delete("a"); codes.emptied("a"); codes.prune(); assert.equal(codes.has("a"), true, "just emptied");
  clock.t = 4 * HOUR; codes.prune(); assert.equal(codes.has("a"), true);
  clock.t = 4 * HOUR + 1; codes.prune(); assert.equal(codes.has("a"), false);
});

test("a rejoin resets the timer", () => {
  const { clock, busy, codes } = registry(); codes.add("a", "");
  clock.t = HOUR / 2; codes.joined("a"); busy.add("a"); assert.equal(codes.get("a").emptySince, null);
  clock.t = 2 * HOUR; busy.delete("a"); codes.emptied("a");
  clock.t = 3 * HOUR; codes.prune(); assert.equal(codes.has("a"), true);
  clock.t = 3 * HOUR + 1; codes.prune(); assert.equal(codes.has("a"), false);
});

test("a full registry evicts the room empty the longest, not the one made first", () => {
  const { clock, codes } = registry(2); codes.add("first", ""); codes.add("second", "");
  clock.t = 10; codes.emptied("first");
  assert.equal(codes.add("next", ""), true); assert.deepEqual(["first", "second", "next"].map(codes.has), [true, false, true]);
});

test("a code expires after 24 hours, occupied or not, with or without a prune", () => {
  const { clock, busy, codes } = registry(); codes.add("a", "Maths"); codes.add("b", ""); busy.add("a"); busy.add("b");
  clock.t = 24 * HOUR; assert.equal(codes.get("a").name, "Maths");
  clock.t = 24 * HOUR + 1; assert.equal(codes.get("a"), undefined); codes.prune(); assert.equal(codes.size, 0);
});

test("a full registry prunes before it evicts anything", () => {
  const { clock, busy, codes } = registry(3); codes.add("busy", ""); busy.add("busy"); codes.add("old", ""); clock.t = HOUR; codes.add("new", "");
  clock.t = HOUR + 1; assert.equal(codes.add("next", ""), true);
  assert.deepEqual(["busy", "old", "new", "next"].map(codes.has), [true, false, true, true]);
});

test("a full registry with nothing to prune evicts the oldest empty room", () => {
  const { busy, codes } = registry(3); for (const c of ["busy", "first", "second"]) codes.add(c, ""); busy.add("busy");
  assert.equal(codes.add("next", ""), true); assert.equal(codes.size, 3);
  assert.deepEqual(["busy", "first", "second", "next"].map(codes.has), [true, false, true, true]);
});

test("a room is refused only when every held code has people in its room", () => {
  const { busy, codes } = registry(2); for (const c of ["a", "b"]) { codes.add(c, ""); busy.add(c); }
  assert.equal(codes.add("c", ""), false); assert.equal(codes.size, 2);
});

test("the timer prunes", async () => {
  const { clock, codes } = registry(); codes.add("a", ""); clock.t = HOUR + 1;
  const timer = codes.start(5); await new Promise(r => setTimeout(r, 40)); clearInterval(timer); assert.equal(codes.size, 0);
});

test("the timer does not keep the process alive", async () => {
  const code = `import { roomCodes } from ${JSON.stringify(new URL("../core/roomcodes.js", import.meta.url).href)}; const t = roomCodes({ max: 1, occupied: () => false }).start(60e3); console.log(t.hasRef());`;
  const { stdout } = await promisify(execFile)(process.execPath, ["--input-type=module", "-e", code], { timeout: 5000 }); // a timer that held the process would be killed here, and reject
  assert.equal(stdout.trim(), "false");
});
