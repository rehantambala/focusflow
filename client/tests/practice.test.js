import test, { after } from "node:test"; import assert from "node:assert/strict"; import { fileURLToPath } from "node:url";
import { createServer } from "vite"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
import { ERROR_TYPES } from "../src/lib/session.js";
// The two practice screens are rendered to markup here. The movement of focus needs a real page: tests/browser/a11y.py checks it, and npm run verify runs that.
globalThis.history ||= {}; globalThis.location ||= { hash: "" }; // read when nav.js loads
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: "custom", logLevel: "error" });
after(() => vite.close());
const { Ask, Result } = await vite.ssrLoadModule("/src/screens/Practice.jsx"), none = () => {};
const item = { type: "mcq", topic: "T", q: "Q", options: ["w", "x", "y", "z"], answer: 0, explanation: "E" };
const ask = (pick, level) => renderToStaticMarkup(h(Ask, { item, pick, level, onPick: none, onLevel: none, onCheck: none }));
const result = pick => renderToStaticMarkup(h(Result, { item, pick, level: 2, onType: none, onNext: none }));
const locked = html => /<button[^>]*class="tk[^"]*"[^>]*disabled=""/.test(html);
test("Check stays locked until an answer and a certainty are both set", () => {
  assert.deepEqual([ask(null, 0), ask(1, 0), ask(null, 2), ask(1, 2)].map(locked), [true, true, true, false]);
  assert.equal(ask(null, 0).match(/class="op" disabled=""/g).length, 3); assert.doesNotMatch(ask(1, 0), /class="op" disabled/); });
test("the score lines come from the marking scheme", () => { for (const s of ["Right +1, wrong 0", "Right +2, wrong −2", "Right +3, wrong −6"]) assert.ok(ask(1, 0).includes(s), s); });
test("the reasons are offered only after a wrong answer", () => {
  assert.equal(ERROR_TYPES.length, 4); for (const e of ERROR_TYPES) { assert.ok(result(1).includes(e.label)); assert.ok(!result(0).includes(e.label)); } });
