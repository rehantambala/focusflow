import test, { after, mock } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
import { createServer } from "vite"; import React, { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
import { GROUNDS, PALETTE, contrast } from "../src/theme/tokens.js";
// The motion kit rendered to markup, with motion allowed and with motion reduced.
let reduced = false; const classes = new Set(), root = { dataset: {}, classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } };
globalThis.history ||= {}; globalThis.location ||= { hash: "" }; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.matchMedia = q => ({ matches: /reduced-motion/.test(q) && reduced }); globalThis.document = { documentElement: root };
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: "custom", logLevel: "error" });
after(() => vite.close());
const { AsyncButton, TicketCard, StubButton, WipeChoice, GrowBar, Stagger, CountUp, KIT_STEP, KIT_MAX } = await vite.ssrLoadModule("/src/ui/shellkit.jsx"), { syncFx } = await vite.ssrLoadModule("/src/theme/fx.js");
const { Question } = await vite.ssrLoadModule("/src/screens/Practice.jsx");
const show = (el, still = false) => { reduced = still; const warn = console.error; console.error = () => {}; try { return renderToStaticMarkup(el); } finally { console.error = warn; } }; // React warns that layout effects do not run here
const none = () => {}, css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const HOVER = /@media \(hover:hover\)\{((?:[^{}]*\{[^{}]*\})*)\}/g; // a hover block and the rules in it
const buttonRules = (text, state) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => [m[1].replace(/\/\*[^]*?\*\//g, "").trim(), m[2]]).filter(([s]) => /\.tk\b/.test(s) && s.includes(`:${state}`));
const choice = p => h(WipeChoice, { label: "Pick one", options: [{ id: "a", label: "First", mark: "A" }, { id: "b", label: "Second", note: "Note" }], value: "b", onChange: none, ...p });
const rows = n => h(Stagger, { as: "ul", className: "work" }, Array.from({ length: n }, (_, i) => h("li", { key: i, style: { color: "inherit" } }, `row ${i}`)));
const KIT = { TicketCard: h(TicketCard, { stub: "Why", "aria-label": "Card" }, "Body"), StubButton: h(StubButton, null, "Begin"), WipeChoice: choice(), GrowBar: h(GrowBar, { v: 40, label: "Read" }), Stagger: rows(3), CountUp: h(CountUp, { n: 40 }) };

test("each piece of the kit renders its content", () => {
  const ticket = show(KIT.TicketCard); assert.match(ticket, /class="sess"/); assert.match(ticket, /class="sess-main">Body</); assert.match(ticket, /class="sess-why">Why</); assert.doesNotMatch(show(h(TicketCard, null, "Body")), /sess-why/);
  assert.match(show(KIT.StubButton), /<button[^>]*class="tk[^>]*>.*Begin.*class="st"/); assert.match(show(h(StubButton, { href: "#app/plan" }, "Open")), /<a class="tk[^>]*href="#app\/plan"/);
  const c = show(KIT.WipeChoice), id = c.match(/<h2[^>]*id="([^"]+)"/)[1]; assert.ok(c.includes(`aria-labelledby="${id}"`)); assert.deepEqual(c.match(/aria-pressed="\w+"/g), ['aria-pressed="false"', 'aria-pressed="true"']);
  assert.match(show(KIT.GrowBar), /aria-valuenow="40".*width:40%.*pr-x/); assert.match(show(h(GrowBar, { v: 140, label: "Read" })), /width:100%/); assert.match(show(KIT.CountUp), />40</);
});
test("the button's hover and focus are in the style sheet, not in script", () => {
  const src = fs.readFileSync(new URL("../src/ui/shellkit.jsx", import.meta.url), "utf8"), wrap = StubButton({ children: "Begin" });
  assert.deepEqual(Object.keys(wrap.props).sort(), ["children", "className"]); assert.deepEqual(Object.keys(wrap.props.children.props), ["children"]);
  assert.doesNotMatch(src, /onPointer(Enter|Leave)|onMouse|onFocus|onBlur/); assert.doesNotMatch(show(KIT.StubButton), /style=/);
  for (const state of ["hover", "focus-visible"]) { const on = buttonRules(css, state); assert.ok(on.some(([s, d]) => s.startsWith(".tk-stub .tk") && d === "--action:var(--hl);--on-action:var(--on-hl)"), state); assert.ok(on.some(([s, d]) => s.endsWith(" .st svg") && d === "transform:translateX(4px)"), state); }
});
test("reduced motion removes the arrow shift and keeps the amber", () => {
  const still = css.split("\n").filter(l => /\.tk-stub .*\.st svg\{transform:none\}/.test(l)); assert.equal(still.length, 2);
  assert.match(still[0], /^@media \(prefers-reduced-motion:reduce\)\{html:not\(\[data-motion="on"\]\) /); assert.match(still[1], /^html\[data-motion="reduce"\] /);
  for (const l of still) { assert.doesNotMatch(l, /--action/); assert.ok(css.indexOf(l) > css.lastIndexOf(":focus-visible .st svg{transform:translateX(4px)}")); }
});
test("disabled and busy buttons are excluded from the hover and focus rules", () => {
  for (const state of ["hover", "focus-visible"]) for (const [sel, body] of buttonRules(css, state)) if (!/^outline:/.test(body)) assert.ok(sel.includes(`.tk:not([disabled],[aria-disabled="true"],[aria-busy="true"]):${state}`), sel); // the focus outline stays on every button
  assert.match(css, /^\.tk\[disabled\],\.tk\[aria-disabled="true"\]\{[^}]*cursor:not-allowed/m);
});
test("button hover rules sit inside the hover media query and focus rules do not", () => {
  const blocks = [...css.matchAll(HOVER)].map(m => m[1]).join(""), outside = css.replace(HOVER, "");
  assert.equal(buttonRules(blocks, "hover").length, 6); assert.deepEqual(buttonRules(outside, "hover"), []);
  assert.equal(buttonRules(outside, "focus-visible").length, 4); assert.deepEqual(buttonRules(blocks, "focus-visible"), []);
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
  for (const line of css.split("\n").filter(l => /\.pr .*animation:pr-/.test(l))) assert.match(line, /^html\.fx /); // the wipe is in the style sheet, under the same switch
});
test("a step that is not open dims its options and never its heading", () => {
  const ask = show(h(Question, { item: { type: "mcq", topic: "T", q: "Q", options: ["w", "x"], answer: 0 }, pick: null, level: 0, n: 0, total: 1, left: 1, onPick: none, onLevel: none, onNext: none }));
  for (const html of [show(choice({ disabled: true })), ask]) { assert.match(html, /<button[^>]*class="op" disabled=""/); for (const tag of html.match(/<(aside|h2|p|div)\b[^>]*>/g)) assert.doesNotMatch(tag, /opacity|aria-disabled/); }
  for (const [, sel] of css.matchAll(/^([^{}@\n]*(?:\.pr|\.qs|\.qz|\.lab)\b[^{}\n]*)\{[^}]*\bopacity:\s*0?\./gm)) assert.match(sel, /\.op:disabled$/, sel);
  for (const [accent, panel] of [[GROUNDS.cream.accent, PALETTE.light], [GROUNDS.evening.accent, GROUNDS.evening.surface]]) assert.ok(contrast(accent, panel) >= 4.5);
});

// AsyncButton is run for real, with a small stand-in for React's hooks because there is no page here. `press` clicks it; `html` is what it shows now.
function run(props) {
  const slots = [], inner = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED.ReactCurrentDispatcher; let at = 0;
  const hooks = { useEffect: none, useRef: v => (slots[at++] ||= { current: v }), useState: v => { const i = at++; if (!(i in slots)) slots[i] = typeof v === "function" ? v() : v; return [slots[i], x => { slots[i] = x; }]; } };
  const tree = () => { const was = inner.current; inner.current = hooks; at = 0; try { return AsyncButton({ children: "Save", busyLabel: "Saving", doneLabel: "Saved", error: "Not saved", ...props }); } finally { inner.current = was; } };
  return { html: () => renderToStaticMarkup(tree()), press: () => tree().props.children[0].props.onClick({ currentTarget: { offsetWidth: 321 } }) };
}
const shows = (html, state, label) => { assert.match(html, new RegExp(`data-state="${state}"`)); assert.match(html, new RegExp(`<button[^>]*><span>${label}</span>`)); };
test("the async button goes idle, busy, success and back to idle after 1200 ms", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    reduced = false; let done, calls = 0; const b = run({ onClick: () => { calls++; return new Promise(r => { done = r; }); } });
    shows(b.html(), "idle", "Save"); assert.doesNotMatch(b.html(), /aria-busy|width:/);
    const first = b.press(); shows(b.html(), "busy", "Saving"); assert.match(b.html(), /aria-busy="true"/); assert.match(b.html(), /style="width:321px"/); assert.match(b.html(), /A7 7/); assert.doesNotMatch(b.html(), /<button[^>]* disabled/);
    await b.press(); assert.equal(calls, 1); // a second press while busy does nothing
    done(); await first; shows(b.html(), "success", "Saved"); assert.match(b.html(), /as-tick/); assert.match(b.html(), /role="status">Saved</); assert.doesNotMatch(b.html(), /aria-busy|width:3/); assert.match(b.html(), /role="alert"[^>]*><\/div>/);
    mock.timers.tick(1199); shows(b.html(), "success", "Saved"); mock.timers.tick(1); shows(b.html(), "idle", "Save");
  } finally { mock.timers.reset(); }
});
test("the async button goes idle, busy, error, says why, and can be tried again", async () => {
  reduced = false; let fail = true; const b = run({ onClick: async () => { if (fail) throw new Error("no"); } });
  shows(b.html(), "idle", "Save"); const first = b.press(); shows(b.html(), "busy", "Saving"); await first;
  shows(b.html(), "error", "Save"); assert.match(b.html(), /role="alert"[^>]*>Not saved</); assert.doesNotMatch(b.html(), /as-tick|aria-busy/);
  mock.timers.enable({ apis: ["setTimeout"] }); try { fail = false; await b.press(); shows(b.html(), "success", "Saved"); assert.doesNotMatch(b.html(), /Not saved/); } finally { mock.timers.reset(); }
});
test("under reduced motion the async button changes its label only", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try { reduced = true; const b = run({ onClick: async () => {} }), icon = html => html.match(/<svg.*?<\/svg>/)[0], still = icon(b.html());
    const first = b.press(); shows(b.html(), "busy", "Saving"); assert.equal(icon(b.html()), still); await first; shows(b.html(), "success", "Saved"); assert.equal(icon(b.html()), still); } finally { reduced = false; mock.timers.reset(); }
});
