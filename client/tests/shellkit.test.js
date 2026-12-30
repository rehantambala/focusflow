import test, { after } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
import { createServer } from "vite"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
import { GROUNDS, PALETTE, contrast } from "../src/theme/tokens.js";
// The motion kit rendered to markup, with motion allowed and with motion reduced.
let reduced = false; const classes = new Set(), root = { dataset: {}, classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } };
globalThis.history ||= {}; globalThis.location ||= { hash: "" }; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.matchMedia = q => ({ matches: /reduced-motion/.test(q) && reduced }); globalThis.document = { documentElement: root };
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: "custom", logLevel: "error" });
after(() => vite.close());
const { GrowBar, Stagger, CountUp, KIT_STEP, KIT_MAX } = await vite.ssrLoadModule("/src/ui/shellkit.jsx"), { syncFx } = await vite.ssrLoadModule("/src/theme/fx.js"), { Ticket } = await vite.ssrLoadModule("/src/ui/ui.jsx");
const { Question } = await vite.ssrLoadModule("/src/screens/Practice.jsx");
const show = (el, still = false) => { reduced = still; const warn = console.error; console.error = () => {}; try { return renderToStaticMarkup(el); } finally { console.error = warn; } }; // React warns that layout effects do not run here
const none = () => {}, css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const HOVER = /@media \(hover:hover\)\{((?:[^{}]*\{[^{}]*\})*)\}/g; // a hover block and the rules in it
const buttonRules = (text, state) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => [m[1].replace(/\/\*[^]*?\*\//g, "").trim(), m[2]]).filter(([s]) => /\.tk\b/.test(s) && s.includes(`:${state}`));
const rows = n => h(Stagger, { as: "ul", className: "work" }, Array.from({ length: n }, (_, i) => h("li", { key: i, style: { color: "inherit" } }, `row ${i}`)));
const KIT = { GrowBar: h(GrowBar, { v: 40, label: "Read" }), Stagger: rows(3), CountUp: h(CountUp, { n: 40 }) };

test("each piece of the kit renders its content", () => {
  assert.match(show(KIT.GrowBar), /aria-valuenow="40".*width:40%.*pr-x/); assert.match(show(h(GrowBar, { v: 140, label: "Read" })), /width:100%/); assert.match(show(KIT.CountUp), />40</);
});
test("the main button is a button, or a link when it has an address, and a busy one cannot be pressed", () => {
  assert.match(show(h(Ticket, null, "Begin")), /^<button type="button" class="tk">Begin<\/button>$/); assert.match(show(h(Ticket, { href: "#app/plan", className: "out" }, "Open")), /^<a class="tk out" href="#app\/plan">Open<\/a>$/); assert.match(show(h(Ticket, { busy: true }, "Wait")), /aria-busy="true" disabled=""/);
});
test("the button's hover and focus are in the style sheet, not in script", () => {
  assert.doesNotMatch(fs.readFileSync(new URL("../src/ui/ui.jsx", import.meta.url), "utf8"), /onPointer(Enter|Leave)|onMouse|onFocus|onBlur/);
  assert.ok(buttonRules(css, "hover").some(([s, d]) => s.startsWith(".tk:not(") && d === "background-color:var(--over);color:var(--on-over);box-shadow:none")); assert.ok(buttonRules(css, "focus-visible").some(([, d]) => d.startsWith("outline:3px solid")));
});
test("disabled and busy buttons are excluded from the hover and focus rules", () => {
  for (const state of ["hover", "focus-visible"]) for (const [sel, body] of buttonRules(css, state)) if (!/^outline:/.test(body)) assert.match(sel, /\.tk\b.*:not\(\[disabled\],\[aria-disabled="true"\],\[aria-busy="true"\]\).*:hover$/, sel); // the focus outline stays on every button
  assert.match(css, /^\.tk\[disabled\],\.tk\[aria-disabled="true"\]\{[^}]*cursor:not-allowed/m);
});
test("button hover rules sit inside the hover media query and focus rules do not", () => {
  const blocks = [...css.matchAll(HOVER)].map(m => m[1]).join(""), outside = css.replace(HOVER, "");
  assert.equal(buttonRules(blocks, "hover").length, 2); assert.deepEqual(buttonRules(outside, "hover"), []);
  assert.equal(buttonRules(outside, "focus-visible").length, 1); assert.deepEqual(buttonRules(blocks, "focus-visible"), []);
});
test("a stagger waits 40 ms between items and stops at the tenth", () => {
  assert.equal(KIT_STEP, 40); assert.equal(KIT_MAX, 10); const wait = [...show(rows(14)).matchAll(/ff-rise [^"]*? (\d+)ms/g)].map(m => +m[1]);
  assert.deepEqual(wait, [0, 40, 80, 120, 160, 200, 240, 280, 320, 360, 360, 360, 360, 360]); });
test("reduced motion shows the same content and the final values", () => {
  assert.match(show(KIT.CountUp, true), />40</); assert.match(show(KIT.GrowBar, true), /width:40%/);
  const plain = s => s.replace(/;?animation:[^;"]*/g, "").replace(/ style=""/g, ""); for (const [k, el] of Object.entries(KIT)) assert.equal(show(el, true), plain(show(el)), k);
});
test("no animation, and no animation class, is present under reduced motion", () => {
  for (const [k, el] of Object.entries(KIT)) assert.doesNotMatch(show(el, true), /animation|class="[^"]*\b(fx|q-in|pop|stamped|stamp|ink)\b/, k);
  reduced = false; syncFx(); assert.ok(classes.has("fx")); reduced = true; syncFx(); assert.ok(!classes.has("fx"));
});
test("a step that is not open dims its options and never its heading", () => {
  const ask = show(h(Question, { item: { type: "mcq", topic: "T", q: "Q", options: ["w", "x"], answer: 0 }, pick: null, level: 0, n: 0, total: 1, left: 1, onPick: none, onLevel: none, onNext: none }));
  for (const html of [ask]) { assert.equal(html.match(/<button[^>]*class="sure"[^>]* disabled=""/g).length, 3); for (const tag of html.match(/<(aside|h2|p|div)\b[^>]*>/g)) assert.doesNotMatch(tag, /opacity|aria-disabled/); }
  for (const [, sel] of css.matchAll(/^([^{}@\n]*(?:\.pr|\.qs|\.qz|\.lab)\b[^{}\n]*)\{[^}]*\bopacity:\s*0?\./gm)) assert.match(sel, /\.op:disabled$/, sel);
  for (const [accent, panel] of [[GROUNDS.paper.accent, PALETTE.rule], [GROUNDS.evening.accent, GROUNDS.evening.surface]]) assert.ok(contrast(accent, panel) >= 4.5);
});
