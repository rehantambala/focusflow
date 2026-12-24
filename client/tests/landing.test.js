// The landing page: when the opening plays, where everything is on the road, how long the opening lasts and the contrast of each pair of colours.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { CAPS, KEY, LIMIT, STICKERS, WORDS, capShown, daysLeft, firstTime, follow, mayPlay, stickerShown, tilt, wordShown, wordSize, wordWidth } from "../src/landing/landing-motion.js"; import { PALETTE as P, contrast, mix } from "../src/theme/tokens.js";
const read = f => fs.readFileSync(new URL(f, import.meta.url), "utf8"), css = read("../src/style.css"), page = read("../src/landing/Landing.jsx"), motion = read("../src/landing/landing-motion.js");
const from = css.indexOf("/* ---------- The road to exam day"), block = css.slice(from, css.indexOf("/* ----------", from + 9));
const yes = { first: true, top: true, user: null, fx: true };
test("the opening plays for a signed-out visitor at the top of the page, with motion allowed, and only from the first paint", () => {
  assert.equal(mayPlay(yes), true); for (const no of [{ user: { name: "A" } }, { fx: false }, { top: false }, { first: undefined }]) assert.equal(mayPlay({ ...yes, ...no }), false, JSON.stringify(no));
});
test("the session is noted under ff-intro as 1, and a second look says no; it is asked only when the opening may play", () => {
  const m = new Map(), store = () => ({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) });
  assert.equal(firstTime(store), true); assert.deepEqual([...m], [["ff-intro", "1"]]); assert.equal(KEY, "ff-intro"); assert.equal(firstTime(store), false); assert.match(motion, /if \(mayPlay\(.*\) && firstTime\(/);
});
test("storage that throws, on reading it, getting or setting, means no opening and no error", () => {
  const bad = () => { throw new Error("refused"); }; for (const store of [bad, () => ({ getItem: bad }), () => ({ getItem: () => null, setItem: bad })]) assert.equal(firstTime(store), false);
});
test("the road tilts from 0 to 79 degrees and narrows from 1 to 0.46 over the first 0.14", () => {
  assert.deepEqual([tilt(0).deg, tilt(0).narrow], [0, 1]); for (const at of [.14, .5, 1]) assert.ok(tilt(at).deg === 79 && Math.abs(tilt(at).narrow - .46) < 1e-9); assert.ok(Math.abs(tilt(.07).deg - 79 * .875) < 1e-9);
});
test("each word and its caption are in full view at its step, and nothing stands on the road before 0.07", () => {
  assert.deepEqual(WORDS.map(w => w[0]), [.26, .44, .62, .82]); WORDS.forEach(([p], i) => { assert.equal(wordShown(p, p), 1); assert.equal(capShown(CAPS[i], p), 1); CAPS.forEach((c, k) => k === i || assert.equal(capShown(c, p), 0)); });
  for (const [p] of WORDS) assert.equal(wordShown(p, .07), 0); for (const [p] of STICKERS) assert.equal(stickerShown(p, .09), 0); assert.equal(wordShown(.26, .4), 0);
});
test("the days fall from 120 to 0 between 0.10 and 0.88, and never rise", () => {
  assert.deepEqual([0, .1, .88, 1].map(daysLeft), [120, 120, 0, 0]); for (let at = 0; at < 1; at += .01) assert.ok(daysLeft(at + .01) <= daysLeft(at));
});
test("the pursuit takes 0.14 of the way in a frame, at the same speed on any screen, and arrives exactly", () => {
  assert.ok(Math.abs(follow(0, 1) - .14) < 1e-9); assert.ok(Math.abs(follow(follow(0, 1, 1000 / 120), 1, 1000 / 120) - .14) < 1e-9); assert.equal(follow(.5, .50005), .50005); let at = 0, n = 0; while (at !== 1 && n < 200) { at = follow(at, 1); n++; } assert.ok(n < 80, n);
});
test("words are laid out 1.3 screens wide, 1.2 on a phone, and never larger than 520 px", () => {
  assert.deepEqual([390, 1000].map(wordWidth), [468, 1300]); assert.equal(wordSize(1000, 650), 520); assert.equal(wordSize(390, 936), 150); assert.equal(wordSize(1413, 500), 520);
});
test("a word and a sticker that have been passed are gone", () => { for (const [p] of WORDS) for (let at = p + .05; at <= 1; at += .01) assert.equal(wordShown(p, at), 0); for (const [p] of STICKERS) assert.equal(stickerShown(p, p + .05), 0); });
test("the opening is over in 2.6 seconds and changes transform and opacity only", () => {
  const ms = { max: 700, slow: 480, base: 280 }, rows = [...block.matchAll(/\[data-intro\][^{}]*\{animation:[\w-]+ var\(--d-(\w+)\) var\(--e-\w+\) (?:calc\()?([\d.]+)s([^;}]*)/g)]; assert.equal(rows.length, 8);
  for (const [line, d, wait, rest] of rows) assert.ok(ms[d] + wait * 1000 + (rest.includes("--i") ? 8 * 60 : 0) < 2600, line); assert.equal(LIMIT, 2600);
  for (const [, body] of block.matchAll(/@keyframes [\w-]+\{((?:[^{}]*\{[^{}]*\})*)\}/g)) for (const [, prop] of body.matchAll(/[{;]([\w-]+):/g)) assert.ok(["transform", "opacity"].includes(prop), prop); assert.doesNotMatch(block, /clip-path|filter:/);
});
test("every pair of text and ground on the page keeps 4.5:1", () => {
  const pairs = [["oxblood", "cream"], ["crimson", "cream"], ["cream", "crimson"], ["cream", "teal"], ["cream", "oxblood"], ["oxblood", "amber"], ["oxblood", "light"]]; for (const [a, b] of pairs) assert.ok(contrast(P[a], P[b]) >= 4.5, `${a} on ${b}`);
  assert.ok(contrast(P.oxblood, mix(P.cream, P.oxblood, .1)) >= 4.5, "a choice under the pointer"); assert.ok(contrast(P.cream, mix(P.oxblood, P.oxblood, .18)) >= 4.5);
  for (const ground of ["teal", "crimson"]) assert.ok(contrast(P.cream, mix(P[ground], P.cream, .1)) >= 4.5, `Try again under the pointer, on ${ground}`);
  assert.doesNotMatch(block, /[;{]color:var\(--amber\)/); // amber text needs an oxblood ground, and there is none here
});
test("the giant words have an edge of at least 3:1 on every ground they cross, which cream alone does not have", () => {
  for (const ground of ["amber", "amberDeep", "cream"]) assert.ok(contrast(P.oxblood, P[ground]) >= 3, ground); assert.ok(contrast(P.cream, P.oxblood) >= 3); assert.ok(contrast(P.cream, P.amber) < 3); assert.match(block, /\.ext\{[^}]*-webkit-text-stroke:\.025em var\(--oxblood\);paint-order:stroke fill/);
});
test("the page keeps its promises in the markup: one h1, no raw HTML, hover only where there is hover", () => {
  const landing = page.slice(0, page.indexOf("export function Setup")); assert.equal(landing.match(/<h1/g).length, 1); for (const s of [page, motion]) assert.doesNotMatch(s, /innerHTML|dangerouslySetInnerHTML/); assert.doesNotMatch(block.replace(/@media \(hover:hover\)\{[^{}]*\{[^{}]*\}\}/g, ""), /:hover/); assert.equal((motion.match(/"scroll"/g) || []).length, 1); assert.match(motion, /passive: true/);
});
