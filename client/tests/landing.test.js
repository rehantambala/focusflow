// The landing page: when the opening plays and how long it lasts, what the scroll does to the first screen, and the promises of the markup.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { COVER, KEY, LEAVE, crossed, firstTime, follow, mayPlay, stage } from "../src/landing/landing-motion.js"; import { STEPS } from "../src/landing/story.js"; import { PALETTE as P, contrast } from "../src/theme/tokens.js";
const read = f => fs.readFileSync(new URL(f, import.meta.url), "utf8"), css = read("../src/style.css"), page = read("../src/landing/Landing.jsx"), motion = read("../src/landing/landing-motion.js");
const from = css.indexOf("/* ---------- Landing (landing/Landing.jsx)"), block = css.slice(from, css.indexOf(".rm{", from));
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
test("the opening is over in two seconds, and the style sheet uses the same times", () => {
  assert.ok(COVER + LEAVE < 2000); assert.ok(block.includes(`[data-intro="cover"] .intro path{animation:wipe-on ${COVER}ms`)); assert.ok(block.includes(`[data-intro="leave"] .intro path{animation:wipe-off ${LEAVE}ms`));
});
test("the stroke covers the first screen, the days fall from 120 to none under it and never rise, and the stroke leaves", () => {
  assert.deepEqual(stage(0), { cover: 0, leave: 0, days: 120, number: 0 }); assert.equal(stage(.36).cover, 1); assert.equal(stage(.35).number, 0); assert.deepEqual([stage(.4).days, stage(.76).days, stage(.79).days], [120, 0, 0]); assert.deepEqual([stage(.8).leave, stage(1).leave, stage(1).number], [0, 1, 0]);
  for (let p = 0; p < 1; p += .01) { assert.ok(stage(p + .01).days <= stage(p).days); assert.ok(stage(p).number === 0 || stage(p).cover === 1, "the number stands only on the finished stroke"); }
});
test("the pursuit takes 0.16 of the way in a frame, at the same speed on any screen, and arrives exactly", () => {
  assert.ok(Math.abs(follow(0, 1) - .16) < 1e-9); assert.ok(Math.abs(follow(follow(0, 1, 1000 / 120), 1, 1000 / 120) - .16) < 1e-9); assert.equal(follow(.5, .5005), .5005); let at = 0, n = 0; while (at !== 1 && n < 200) { at = follow(at, 1); n++; } assert.ok(n < 60, n);
});
test("a step is crossed out as the next one rises over it", () => { assert.equal(crossed(900, 800), 0); assert.equal(crossed(320, 800), 1); assert.ok(crossed(500, 800) > 0 && crossed(500, 800) < 1); });
test("there are ten steps, each with a drawing that exists", () => { const art = read("../src/ui/Art.jsx"); assert.equal(STEPS.length, 10); for (const [k, head, text] of STEPS) { assert.ok(art.includes(`\n  ${k}: `), k); assert.ok(head && text, k); } });
test("every pair of text and ground on the page keeps 4.5:1", () => {
  for (const [a, b] of [["brown", "paper"], ["brown", "white"], ["slate", "mark"], ["paper", "slate"], ["mark", "slate"], ["white", "slate"]]) assert.ok(contrast(P[a], P[b]) >= 4.5, `${a} on ${b}`);
  for (const line of block.split("\n").filter(l => /[;{]color:var\(--mark\)/.test(l))) assert.match(line, /^\.foot\{/, "orange text stands on the dark ground only");
});
test("the page keeps its promises in the markup: one h1, no raw HTML, and nothing moves without the motion file or html.fx", () => {
  const landing = page.slice(0, page.indexOf("export function Setup")); assert.equal(landing.match(/<h1/g).length, 1); for (const s of [page, motion]) assert.doesNotMatch(s, /innerHTML|dangerouslySetInnerHTML/);
  for (const [, sel, body] of block.replace(/\/\*[^]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/(^|;)(animation|transition):/.test(body)) assert.match(sel.trim(), /^(html\.fx|\[data-intro)/, sel);
  assert.doesNotMatch(block, /linear/); assert.match(motion, /removeEventListener\("scroll", look\)/); assert.match(motion, /passive: true/);
});
