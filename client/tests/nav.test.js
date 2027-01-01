// The stroke between pages and the scroll bookkeeping, run under plain Node with stand-ins for the browser: node --test tests/nav.test.js
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";

const store = new Map(); let wipe = null, hist = { state: null }, scrolled = [], mainFocused = 0, reduced = false;
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.matchMedia = () => ({ matches: reduced });
globalThis.innerWidth = 1000; globalThis.innerHeight = 800; globalThis.scrollY = 0; globalThis.scrollTo = (x, y) => { const top = typeof x === "object" ? x.top : y; scrolled.push(top); globalThis.scrollY = top; };
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {}; globalThis.requestAnimationFrame = f => setTimeout(f, 0);
globalThis.history = { get state() { return hist.state; }, replaceState: (s) => { hist.state = s; } };
const main = { focus: () => { mainFocused++; } };
const rootEl = { dataset: {}, scrollHeight: 5000 };
globalThis.document = { documentElement: rootEl, visibilityState: "visible", querySelector: q => (q === ".wipe" ? wipe : main), getElementById: () => main };
const { HALF, transition, pageChanged, isStill } = await import("../src/lib/nav.js");

const wait = ms => new Promise(r => setTimeout(r, ms));
test("without the stroke on the page, in a hidden tab or with motion reduced, the update happens at once", () => {
  let done = 0; const up = () => { done++; }; transition(up); assert.equal(done, 1);
  wipe = { dataset: {} }; reduced = true; assert.equal(isStill(), true); transition(up); assert.equal(done, 2); store.set("ff.motion", "on"); assert.equal(isStill(), false); store.set("ff.motion", "reduce"); reduced = false; assert.equal(isStill(), true); transition(up); assert.equal(done, 3); store.clear();
  document.visibilityState = "hidden"; transition(up); assert.equal(done, 4); document.visibilityState = "visible"; assert.equal(wipe.dataset.run, undefined); wipe = null;
});
test("the page changes only once the stroke has covered it, and the stroke then leaves", async () => {
  wipe = { dataset: {} }; const seen = []; transition(() => seen.push(wipe.dataset.run)); assert.equal(wipe.dataset.run, "cover"); assert.deepEqual(seen, []);
  transition(() => seen.push("second")); await wait(HALF + 60); assert.deepEqual(seen, ["leave", "second"], "what is asked for meanwhile joins the same change, in order"); assert.equal(wipe.dataset.run, "leave");
  transition(() => seen.push("third")); assert.deepEqual(seen.at(-1), "third", "while the stroke leaves, nothing waits"); await wait(HALF + 60); assert.equal(wipe.dataset.run, undefined); wipe = null;
});
test("a new page starts at the top, and going back returns to where that page was scrolled to", async () => {
  hist.state = { ff: 0 }; scrolled = []; globalThis.scrollY = 700; let applied = 0;
  hist.state = null; pageChanged("today", "plan", () => { applied++; }); assert.deepEqual(hist.state, { ff: 1 }); assert.equal(scrolled.at(-1), 0); assert.equal(applied, 1); assert.ok(mainFocused >= 1);
  globalThis.scrollY = 300; hist.state = null; pageChanged("plan", "materials", () => {}); assert.deepEqual(hist.state, { ff: 2 });
  hist.state = { ff: 1 }; pageChanged("materials", "plan", () => {}); assert.equal(scrolled.at(-1), 300, "entry 1 was left at 300");
  hist.state = { ff: 0 }; pageChanged("plan", "today", () => {}); assert.equal(scrolled.at(-1), 700, "entry 0 was left at 700");
});
test("a change that keeps the same page only applies the update", () => {
  wipe = { dataset: {} }; let applied = 0; hist.state = null; pageChanged("session", "session", () => { applied++; }); assert.equal(applied, 1); assert.equal(wipe.dataset.run, undefined); wipe = null;
});
test("the stroke in the style sheet takes the time nav.js waits, moves nothing but itself, and needs html.fx", () => {
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8"), block = css.slice(css.indexOf("/* ---------- Movement between pages"), css.indexOf("/* ---------- end of movement between pages")).replace(/\/\*[^]*?\*\//g, "");
  assert.deepEqual(block.match(/\d+ms/g), [`${HALF}ms`, `${HALF}ms`]); assert.doesNotMatch(block, /linear/);
  for (const line of block.split("\n").filter(l => /animation:|visibility:visible/.test(l))) assert.match(line, /^html\.fx \.wipe\[data-run/); assert.match(block, /pointer-events:none;visibility:hidden/);
  for (const [, body] of block.matchAll(/@keyframes [\w-]+\{((?:[^{}]*\{[^{}]*\})*)\}/g)) for (const [, rule] of body.matchAll(/\{([^}]*)\}/g)) assert.match(rule, /^stroke-dashoffset:-?[01]$/);
});
