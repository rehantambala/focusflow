// The rules that decide whether the opening sequence plays, the tilt, and the words the landing motion file shows (lang.test.js does not read that file).
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { KEY, LIMIT, firstTime, mayPlay, tiltFor } from "../src/landing/landing-motion.js"; import en from "../src/lang/en.js";
const yes = { first: true, fresh: true, user: null, fx: true };
test("the opening plays for a signed-out visitor, once, with motion allowed, and only from the first paint", () => {
  assert.equal(mayPlay(yes), true);
  for (const no of [{ user: { name: "A" } }, { fx: false }, { fresh: false }, { first: undefined }]) assert.equal(mayPlay({ ...yes, ...no }), false, JSON.stringify(no));
});
test("the session is noted under ff-intro as 1, and a second look says no", () => {
  const m = new Map(), store = () => ({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) });
  assert.equal(firstTime(store), true); assert.deepEqual([...m], [["ff-intro", "1"]]); assert.equal(KEY, "ff-intro"); assert.equal(firstTime(store), false);
});
test("storage that throws, on reading it, getting or setting, means no opening and no error", () => {
  const bad = () => { throw new Error("refused"); };
  for (const store of [bad, () => ({ getItem: bad }), () => ({ getItem: () => null, setItem: bad })]) assert.equal(firstTime(store), false);
});
test("the ticket never turns more than six degrees, and turns toward the pointer", () => {
  assert.deepEqual(tiltFor(0, 0).map(Math.abs), [0, 0]); assert.equal(tiltFor(1, 0)[1], 6); assert.ok(tiltFor(0, 1)[0] < 0);
  for (const [x, y] of [[1, 1], [-3, 2], [.4, -.9]]) assert.ok(Math.hypot(...tiltFor(x, y)) <= 6.0001);
});
test("the sequence lasts at most 6.5 seconds", () => {
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8"), [, run, wait] = css.match(/animation:iv-up ([\d.]+)s var\(--e-inOut\) ([\d.]+)s/);
  assert.ok(+run + +wait <= 6.5); assert.equal(LIMIT, 6500);
});
test("every phrase in the landing motion file is in the language files", () => {
  const src = fs.readFileSync(new URL("../src/landing/landing-motion.js", import.meta.url), "utf8"), keys = [...src.matchAll(/\bt\("([^"]+)"/g)].map(m => m[1]);
  assert.ok(keys.length > 5); for (const k of [...keys, "Guessing", "Fairly sure"]) assert.ok(Object.hasOwn(en, k), k);
});
