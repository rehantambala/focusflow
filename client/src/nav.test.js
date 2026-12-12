// The direction rules and the scroll bookkeeping, run under plain Node with stand-ins for the browser: node --test src/nav.test.js
import test from "node:test"; import assert from "node:assert/strict";

const store = new Map(), anims = []; let hist = { state: null }, scrolled = [], mainFocused = 0, reduced = false;
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.matchMedia = () => ({ matches: reduced });
globalThis.innerWidth = 1000; globalThis.innerHeight = 800; globalThis.scrollY = 0; globalThis.scrollTo = (x, y) => { const top = typeof x === "object" ? x.top : y; scrolled.push(top); globalThis.scrollY = top; };
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {}; globalThis.requestAnimationFrame = f => setTimeout(f, 0);
globalThis.history = { get state() { return hist.state; }, replaceState: (s) => { hist.state = s; } };
const main = { animate: (k, o) => anims.push({ k, o }), focus: () => { mainFocused++; } };
const rootEl = { dataset: {}, scrollHeight: 5000 };
globalThis.document = { documentElement: rootEl, visibilityState: "visible", querySelector: () => main, getElementById: () => main };
const { direction, transition, pageChanged, isStill } = await import("./nav.js");

test("tabs go forward to the right and back to the left", () => {
  assert.equal(direction("today", "plan"), "forward"); assert.equal(direction("plan", "today"), "back"); assert.equal(direction("plan", "materials"), "forward"); assert.equal(direction("help", "progress"), "back");
});
test("starting something is forward and coming out of it is back", () => {
  assert.equal(direction("today", "length"), "forward"); assert.equal(direction("length", "session"), "forward"); assert.equal(direction("session", "today"), "back"); assert.equal(direction("test", "plan"), "back"); assert.equal(direction("practice", "test"), "forward"); assert.equal(direction("session", "length"), "back");
});
test("an unknown page counts as the first one", () => { assert.equal(direction("nonsense", "plan"), "forward"); assert.equal(direction("plan", "nonsense"), "back"); });

test("without View Transitions the update still happens at once, and the main area eases in from the matching side", () => {
  anims.length = 0; let done = 0; assert.equal(transition(() => { done++; }, "forward"), undefined); assert.equal(done, 1);
  assert.match(anims[0].k[0].transform, /translateX\(\d+(\.\d+)?px\)/); transition(() => {}, "back"); assert.match(anims[1].k[0].transform, /translateX\(-\d/);
});
test("reduced motion removes the movement", () => {
  anims.length = 0; reduced = true; assert.equal(isStill(), true); transition(() => {}, "forward"); assert.equal(anims.length, 0);
  store.set("ff.motion", "on"); assert.equal(isStill(), false); store.set("ff.motion", "reduce"); reduced = false; assert.equal(isStill(), true); store.clear();
});
test("with View Transitions the direction is set while it runs and removed afterwards", async () => {
  let finish; const fin = new Promise(r => { finish = r; }); let ran = 0;
  document.startViewTransition = cb => { cb(); ran++; return { ready: Promise.resolve(), updateCallbackDone: Promise.resolve(), finished: fin }; };
  transition(() => {}, "back"); assert.equal(rootEl.dataset.nav, "back"); assert.equal(ran, 1); finish(); await fin; await new Promise(r => setTimeout(r, 0)); assert.equal(rootEl.dataset.nav, undefined);
  reduced = true; transition(() => {}, "forward"); assert.equal(rootEl.dataset.nav, "still"); reduced = false;
  // a newer transition is not cleared by an older one finishing
  let f1, f2; document.startViewTransition = cb => { cb(); const p = new Promise(r => { (f1 ? f2 = r : f1 = r); }); return { ready: Promise.resolve(), updateCallbackDone: Promise.resolve(), finished: p }; };
  transition(() => {}, "forward"); transition(() => {}, "back"); f1(); await new Promise(r => setTimeout(r, 0)); assert.equal(rootEl.dataset.nav, "back"); f2(); await new Promise(r => setTimeout(r, 0)); assert.equal(rootEl.dataset.nav, undefined);
});
test("a new page starts at the top, and going back returns to where that page was scrolled to", async () => {
  delete document.startViewTransition; hist.state = { ff: 0 }; scrolled = []; globalThis.scrollY = 700; let applied = 0;
  hist.state = null; pageChanged("today", "plan", () => { applied++; }); assert.deepEqual(hist.state, { ff: 1 }); assert.equal(scrolled.at(-1), 0); assert.equal(applied, 1); assert.ok(mainFocused >= 1);
  globalThis.scrollY = 300; hist.state = null; pageChanged("plan", "materials", () => {}); assert.deepEqual(hist.state, { ff: 2 });
  hist.state = { ff: 1 }; pageChanged("materials", "plan", () => {}); assert.equal(scrolled.at(-1), 300, "entry 1 was left at 300");
  hist.state = { ff: 0 }; pageChanged("plan", "today", () => {}); assert.equal(scrolled.at(-1), 700, "entry 0 was left at 700");
});
test("a change that keeps the same page only applies the update", () => {
  let applied = 0; hist.state = null; const before = anims.length; pageChanged("session", "session", () => { applied++; }); assert.equal(applied, 1); assert.equal(anims.length, before);
});
