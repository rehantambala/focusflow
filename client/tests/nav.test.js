// The direction rules and the scroll bookkeeping, run under plain Node with stand-ins for the browser: node --test tests/nav.test.js
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";

const store = new Map(), anims = []; let hist = { state: null }, scrolled = [], mainFocused = 0, reduced = false;
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.matchMedia = () => ({ matches: reduced });
globalThis.innerWidth = 1000; globalThis.innerHeight = 800; globalThis.scrollY = 0; globalThis.scrollTo = (x, y) => { const top = typeof x === "object" ? x.top : y; scrolled.push(top); globalThis.scrollY = top; };
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {}; globalThis.requestAnimationFrame = f => setTimeout(f, 0);
globalThis.history = { get state() { return hist.state; }, replaceState: (s) => { hist.state = s; } };
const main = { animate: (k, o) => anims.push({ k, o }), focus: () => { mainFocused++; } };
const vars = new Map(), rootEl = { dataset: {}, scrollHeight: 5000, style: { setProperty: (k, v) => vars.set(k, v), removeProperty: k => vars.delete(k) } };
globalThis.getComputedStyle = () => ({ backgroundColor: "rgb(29, 95, 97)" });
globalThis.document = { documentElement: rootEl, visibilityState: "visible", querySelector: () => main, getElementById: () => main };
const { direction, transition, pageChanged, isStill } = await import("../src/lib/nav.js");

test("the main pages are at one level, so moving among them is a swap whatever their order", () => {
  for (const [a, b] of [["today", "plan"], ["plan", "today"], ["plan", "materials"], ["help", "progress"], ["today", "practice"], ["nonsense", "plan"], ["length", "test"]]) assert.equal(direction(a, b), "swap", `${a} to ${b}`);
});
test("going deeper is forward and coming out is back", () => {
  for (const [a, b] of [["today", "length"], ["length", "session"], ["practice", "test"], ["help", "session"], ["test", "session"]]) { assert.equal(direction(a, b), "forward", `${a} to ${b}`); assert.equal(direction(b, a), "back", `${b} to ${a}`); }
});

test("without View Transitions the update still happens at once, and the main area only fades in", async () => {
  const { DUR, EASE } = await import("../src/theme/fx.js");
  anims.length = 0; let done = 0; for (const dir of ["forward", "back", "swap"]) assert.equal(transition(() => { done++; }, dir), undefined); assert.equal(done, 3); assert.equal(anims.length, 3);
  for (const { k, o } of anims) { assert.deepEqual(k, [{ opacity: 0 }, { opacity: 1 }]); assert.deepEqual(o, { duration: DUR.base, easing: EASE.out }); }
});
test("reduced motion removes the movement", () => {
  anims.length = 0; reduced = true; assert.equal(isStill(), true); transition(() => {}, "forward"); assert.equal(anims.length, 0);
  store.set("ff.motion", "on"); assert.equal(isStill(), false); store.set("ff.motion", "reduce"); reduced = false; assert.equal(isStill(), true); store.clear();
});
test("with View Transitions the direction is set while it runs and removed afterwards", async () => {
  let finish; const fin = new Promise(r => { finish = r; }); let ran = 0;
  document.startViewTransition = cb => { cb(); ran++; return { ready: Promise.resolve(), updateCallbackDone: Promise.resolve(), finished: fin }; };
  transition(() => {}, "back"); assert.equal(rootEl.dataset.nav, "back"); assert.equal(ran, 1); assert.equal(vars.get("--nav-ground"), "rgb(29, 95, 97)"); finish(); await fin; await new Promise(r => setTimeout(r, 0)); assert.equal(rootEl.dataset.nav, undefined); assert.equal(vars.size, 0);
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
test("the page movement in the style sheet uses tokens, 16 px at most, and only transform and opacity", () => {
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8"), block = css.slice(css.indexOf("/* ---------- Movement between pages"), css.indexOf("/* ---------- end of movement between pages")).replace(/\/\*[^]*?\*\//g, "");
  assert.ok(block.length > 500); assert.deepEqual(block.match(/\d+ms/g), ["180ms"], "the one fixed time is the fade under reduced motion"); assert.doesNotMatch(block, /cubic-bezier|box-shadow|filter|\d%/);
  const has = (dir, part, name) => assert.ok(block.includes(`html.fx[data-nav=${dir}]::view-transition-${part}(root){animation-name:${name}}`), `${dir} ${part}`);
  has("forward", "old", "ff-nav-out-l"); has("forward", "new", "ff-nav-in-r"); has("back", "old", "ff-nav-out-r"); has("back", "new", "ff-nav-in-l"); assert.doesNotMatch(block, /\[data-nav=swap\]::[^{]*\{animation-name/);
  assert.match(block, /-old\(root\)\{mix-blend-mode:normal;animation:ff-nav-off var\(--d-fast\) var\(--e-out\) both\}/); assert.match(block, /-new\(root\)\{mix-blend-mode:normal;animation:ff-fade var\(--d-base\) var\(--e-out\) both\}/);
  assert.deepEqual([...block.matchAll(/translateX\((-?\d+)px\)/g)].map(m => +m[1]), [-16, 16, 16, -16]);
  for (const [, sel] of block.replace(/@keyframes [\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g, "").matchAll(/([^{}]+)\{/g)) for (const one of sel.trim().split(/,(?=html)/)) assert.match(one, /^(html\.fx[:[]|html\[data-nav(=still)?\]::view-transition-group\(root\)|\.page:focus)/, one);
  for (const [el, name] of [[".top", "ff-top"], [".dock", "ff-dock"], ["dialog.sheet", "ff-sheet"]]) assert.ok(block.includes(` ${el}{view-transition-name:${name}}`), el);
});
test("only a swap between main pages arrives without the page's entrance", () => {
  delete document.startViewTransition; const go = (a, b) => { hist.state = null; let during; pageChanged(a, b, () => { during = rootEl.dataset.settled; }); assert.equal(during, rootEl.dataset.settled, "it is set before the page is drawn"); return rootEl.dataset.settled; };
  assert.equal(go("today", "plan"), "1"); assert.equal(go("plan", "progress"), "1"); assert.equal(go("progress", "length"), undefined); assert.equal(go("length", "test"), undefined); assert.equal(go("test", "today"), undefined);
  go("today", "plan"); transition(() => {}, "swap"); assert.equal(rootEl.dataset.settled, undefined, "signing in and out keep the entrance");
});
test("the style sheet holds the entrances back on a settled page, and only those", () => {
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8"), lines = css.split("\n").filter(l => l.includes("data-settled]"));
  for (const name of ["ff-wipe var(--d-slow)", "ff-rise var(--d-slow)", "ff-day var(--d-slow)", "ff-rise var(--d-base)", "hero-grow var(--d-slow)"]) assert.ok(lines.some(l => l.startsWith("html.fx:where(:not([data-settled])) ") && l.includes(`animation:${name}`)), name);
  assert.ok(lines.some(l => l.startsWith('html[data-settled] .page [style*="ff-rise"]{animation:none!important}'))); assert.equal(lines.length, 6, "the five entrances and the letters of a screen's title");
});
