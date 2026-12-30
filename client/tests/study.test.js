import test, { after } from "node:test"; import assert from "node:assert/strict"; import { fileURLToPath } from "node:url";
import { createServer } from "vite"; import { createElement as h } from "react"; import { renderToStaticMarkup as show } from "react-dom/server";
// The parts of a question as markup. Lifting the sheet by key, press and drag needs a real page: tests/browser/redsheet.py.
globalThis.history ||= {}; globalThis.location ||= { hash: "" };
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: "custom", logLevel: "error" }); after(() => vite.close());
const { Sheet, Choices, Sure, THICK } = await vite.ssrLoadModule("/src/ui/study.jsx"), none = () => {};
test("an answer under the sheet is not on the page in any form until the sheet is lifted", () => {
  const sheet = open => show(h(Sheet, { open, onLift: none, label: "Lift the sheet" }, h("p", null, "Kinetic energy")));
  assert.doesNotMatch(sheet(false), /Kinetic/); assert.match(sheet(false), /<button[^>]*tabindex="0"[^>]*>Lift the sheet/i);
  assert.match(sheet(true), /Kinetic energy/); assert.match(sheet(true), /<button[^>]*tabindex="-1" aria-hidden="true"/i, "the lifted sheet is out of the way of a reader and of Tab");
});
test("the surer, the thicker: guessing, fairly sure, certain", () => {
  assert.ok(THICK[1] < THICK[2] && THICK[2] < THICK[3]); const s = show(h(Sure, { onChange: none })); for (const n of [1, 2, 3]) assert.ok(s.includes(`--h:${THICK[n]}px`));
});
test("several answers can be right, each is named in words, and none before marking", () => {
  const item = { type: "msq", options: ["a", "b", "c"], answer: [0, 2] }, of = done => show(h(Choices, { item, pick: [0, 1], onPick: none, done, level: 2 }));
  assert.doesNotMatch(of(false), /Correct|Your answer|class="op (right|wrong)"/); assert.equal(of(true).match(/>Correct</g).length, 2); assert.equal(of(true).match(/>Your answer</g).length, 1); assert.ok(of(true).includes(`--h:${THICK[2]}px`));
});
