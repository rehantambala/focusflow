// The shared motion module under plain Node, with stand-ins for the browser: node --test tests/fx.test.js
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";

const store = new Map(); let reduced = false, frames = [], observed = [], observerCb = null, disconnected = 0;
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.matchMedia = q => ({ matches: /reduce/.test(q) ? reduced : /hover: none/.test(q) ? coarse : false });
let coarse = false;
globalThis.history = { state: null, replaceState() {} };
globalThis.innerWidth = 1000; globalThis.innerHeight = 800;
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.requestAnimationFrame = f => { frames.push(f); return frames.length; }; globalThis.cancelAnimationFrame = () => {};
globalThis.IntersectionObserver = class { constructor(cb) { observerCb = cb; } observe(e) { observed.push(e); } unobserve() {} disconnect() { disconnected++; } };
const classes = new Set(), rootEl = { dataset: {}, classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: c => classes.has(c) }, animate: () => ({}) };
let started = 0; globalThis.document = { documentElement: rootEl, visibilityState: "visible", querySelectorAll: () => [] };
const { DUR, EASE, STEP, STAGGER_CAP, delayFor, delays, stagger, syncFx, reveal, countUp, circleRadius, themeTransition, parallax, flash, motionTier, setReduced, bezier } = await import("../src/theme/fx.js");
const el = () => ({ dataset: {}, textContent: "", style: { v: {}, setProperty(k, v) { this.v[k] = v; }, removeProperty(k) { delete this.v[k]; } }, animate() { flash.calls = (flash.calls || 0) + 1; } });
const cores = n => Object.defineProperty(globalThis, "navigator", { value: { hardwareConcurrency: n }, configurable: true }); // Node's own navigator reports the machine's cores
const reset = () => { cores(8); store.clear(); reduced = false; coarse = false; frames = []; observed = []; observerCb = null; disconnected = 0; classes.clear(); delete rootEl.dataset.nav; started = 0; delete document.startViewTransition; };

test("durations follow the brief: feedback under 200 ms, entrances at most 700 ms, in order", () => {
  assert.ok(DUR.tap < 200 && DUR.fast < 200); assert.ok(DUR.max <= 700);
  const v = Object.values(DUR); assert.deepEqual([...v].sort((a, b) => a - b), v);
  for (const e of Object.values(EASE)) assert.match(e, /^cubic-bezier\(/);
});

test("the CSS tokens agree with the module", () => {
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  for (const [k, ms] of Object.entries(DUR)) assert.match(css, new RegExp(`--d-${k}:${ms}ms`), `--d-${k}`);
  for (const [k, c] of Object.entries(EASE)) assert.ok(css.includes(`--e-${k}:${c}`), `--e-${k}`);
  assert.match(css, new RegExp(`--step:${STEP}ms`));
});

test("stagger delays grow by one step and stop at the cap", () => {
  assert.deepEqual(delays(4), [0, STEP, STEP * 2, STEP * 3]);
  const long = delays(40); assert.equal(long[0], 0); assert.ok(Math.max(...long) <= STAGGER_CAP); assert.equal(long.at(-1), STAGGER_CAP);
  assert.ok(long.every((d, i) => i === 0 || d >= long[i - 1]));
  assert.deepEqual(delays(0), []); assert.deepEqual(delays(1), [0]); assert.equal(delayFor(3, 1), 0); assert.equal(delayFor(-2, 5), 0);
});

test("stagger writes --d on each child", () => {
  const kids = [el(), el(), el()]; stagger({ children: kids }); assert.deepEqual(kids.map(k => k.style.v["--d"]), ["0ms", `${STEP}ms`, `${STEP * 2}ms`]); stagger(null);
});

test("syncFx follows the motion setting: system, and the choice in Settings", () => {
  reset(); assert.equal(syncFx(), true); assert.ok(classes.has("fx"));
  reduced = true; assert.equal(syncFx(), false); assert.ok(!classes.has("fx"));
  store.set("ff.motion", "on"); assert.equal(syncFx(), true); // Motion on overrides the system setting
  store.set("ff.motion", "reduce"); reduced = false; assert.equal(syncFx(), false);
});

test("reveal marks items when they scroll into view, and never leaves them hidden", () => {
  reset(); const a = el(), b = el(), root = { querySelectorAll: () => [a, b] };
  const stop = reveal(root); assert.equal(observed.length, 2); assert.equal(a.dataset.rv, undefined);
  observerCb([{ isIntersecting: false, target: a }, { isIntersecting: true, target: b }]); assert.equal(b.dataset.rv, "in"); assert.equal(a.dataset.rv, undefined);
  stop(); assert.ok(disconnected >= 1);
});

test("reveal with reduced motion shows everything at once and does not observe", () => {
  reset(); reduced = true; const a = el(), root = { querySelectorAll: () => [a] };
  reveal(root); assert.equal(a.dataset.rv, "in"); assert.equal(observed.length, 0);
});

test("countUp reaches the exact value, and sets it at once when motion is reduced", () => {
  reset(); const a = el(); countUp(a, 40); assert.equal(a.textContent, "0"); assert.equal(frames.length, 1);
  frames.shift()(1000); frames.shift()(1240); assert.ok(Number(a.textContent) > 0 && Number(a.textContent) < 40); frames.shift()(1600); assert.equal(a.textContent, "40");
  reduced = true; const b = el(); countUp(b, 40); assert.equal(b.textContent, "40"); assert.equal(frames.length, 0);
  reduced = false; const c = el(); countUp(c, "x"); assert.equal(c.textContent, "0");
  const d = el(), stop = countUp(d, 12); stop(); assert.equal(d.textContent, "12");
});

test("the circle reaches the farthest corner", () => {
  assert.equal(circleRadius(0, 0, 300, 400), 500); assert.equal(circleRadius(150, 200, 300, 400), Math.hypot(150, 200)); assert.equal(circleRadius(300, 400, 300, 400), 500);
});

test("themeTransition applies the change once with and without View Transitions, and at once when motion is reduced", async () => {
  reset(); let n = 0; themeTransition(() => n++); assert.equal(n, 1); // no View Transitions API: applied directly
  document.startViewTransition = fn => { started++; fn(); const p = Promise.resolve(); return { ready: p, updateCallbackDone: p, finished: p }; };
  themeTransition(() => n++, { x: 10, y: 20 }); assert.equal(n, 2); assert.equal(started, 1); assert.equal(rootEl.dataset.nav, "theme");
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); assert.equal(rootEl.dataset.nav, undefined);
  reduced = true; themeTransition(() => n++); assert.equal(n, 3); assert.equal(started, 1);
  reduced = false; rootEl.dataset.nav = "forward"; themeTransition(() => n++); assert.equal(n, 4); assert.equal(started, 1); // a page change is already running
});

test("parallax is off for touch screens and for reduced motion", () => {
  reset(); const a = el(); let added = 0; globalThis.addEventListener = () => added++;
  parallax(a); assert.equal(added, 1); added = 0; coarse = true; parallax(a); assert.equal(added, 0); coarse = false; reduced = true; parallax(a); assert.equal(added, 0);
  reduced = false; parallax(a); assert.equal(added, 1, "on again, so the zeros above come from touch and reduced motion alone");
  assert.equal(typeof parallax(null), "function"); globalThis.addEventListener = () => {};
});

test("flash is skipped when motion is reduced", () => {
  reset(); flash.calls = 0; const a = el(); flash(a); assert.equal(flash.calls, 1); reduced = true; flash(a); assert.equal(flash.calls, 1); flash(null);
});

test("the motion tier: reduced by the system or the control, low on touch or few cores, full otherwise", () => {
  reset(); globalThis.dispatchEvent = () => true;
  cores(8); assert.equal(motionTier(), "full"); cores(4); assert.equal(motionTier(), "low"); cores(8); coarse = true; assert.equal(motionTier(), "low"); coarse = false;
  setReduced(true); assert.equal(store.get("ff.motion"), "reduce"); assert.equal(motionTier(), "reduced"); setReduced(false); assert.equal(store.get("ff.motion"), ""); assert.equal(motionTier(), "full");
  reduced = true; assert.equal(motionTier(), "reduced"); setReduced(false); assert.equal(store.get("ff.motion"), "on"); assert.equal(motionTier(), "full"); reset();
});

test("an easing as a function starts at 0, ends at 1 and matches its curve", () => {
  const line = bezier("cubic-bezier(0,0,1,1)"), spring = bezier(EASE.spring), both = bezier(EASE.inOut);
  for (const f of [line, spring, both]) { assert.equal(f(0), 0); assert.equal(f(1), 1); }
  assert.ok(Math.abs(line(.3) - .3) < 1e-4); assert.ok(Math.abs(both(.5) - .5) < 1e-4); assert.ok(Math.max(...[.5, .6, .7, .8].map(spring)) > 1); // the spring passes its mark, then settles
});
