import test, { after } from "node:test"; import assert from "node:assert/strict"; import { fileURLToPath } from "node:url";
import { createServer } from "vite"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
import { CAUSES } from "../src/lib/notebook.js"; import { CERTAINTY, mark, signed } from "../src/lib/session.js";
// The question and the result are rendered to markup here. The movement of focus needs a real page: tests/browser/a11y.py checks it, and npm run verify runs that.
globalThis.history ||= {}; globalThis.location ||= { hash: "" }; // read when nav.js loads
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: "custom", logLevel: "error" });
after(() => vite.close());
const { Question, Result } = await vite.ssrLoadModule("/src/screens/Practice.jsx"), none = () => {};
const item = { type: "mcq", topic: "T", q: "Q", options: ["w", "x", "y", "z"], answer: 0, explanation: "Because E." };
const ask = (pick, level = 0, more) => renderToStaticMarkup(h(Question, { item, pick, level, n: 0, total: 3, left: 4, onPick: none, onLevel: none, onCause: none, onNote: none, onNext: none, ...more })), live = s => s.split('aria-live="polite">')[1].split("</div><p class")[0];
const result = (log, stored = "ok") => renderToStaticMarkup(h(Result, { log, cards: [], stored }));
test("how sure is closed until there is an answer, and nothing of the answer is on the page before both are given", () => {
  assert.equal(ask(null).match(/class="sure"[^>]* disabled=""/g).length, 3); assert.doesNotMatch(ask(1), /disabled=""/);
  for (const s of [ask(null), ask(1)]) { assert.match(s, /aria-live="polite"><\/div>/, "the live part is empty"); assert.ok(!s.includes("Because E.") && !s.includes("Correct") && !s.includes("The answer is")); }
  assert.match(live(ask(1, 3)), /Not this one\. 6 marks lost\..*You were certain\. The answer is w\..*Because E\./); assert.match(ask(1, 3), /class="op right" style="--h:50px".*Correct<\/b>/); assert.match(ask(0, 1), /class="op right" style="--h:9px"/); assert.match(ask(1, 3), /Your answer/);
});
test("the score lines come from the marking scheme", () => { for (const c of CERTAINTY) assert.ok(ask(1).includes(`Right ${signed(mark(c.level, true))}, wrong ${signed(mark(c.level, false))}`)); });
test("the causes and the note are offered only after a wrong answer", () => { for (const c of CAUSES) { assert.ok(ask(1, 2).includes(c.label)); assert.ok(!ask(0, 2).includes(c.label)); } assert.match(ask(1, 2), /id="why-one"[^>]*maxLength="200"/i); });
test("the notebook line says only what the server confirmed", () => { assert.ok(!ask(1, 2).includes("Saved to your mistake book.")); assert.ok(ask(1, 2, { book: { failed: true } }).includes("is not in your mistake book yet")); assert.ok(ask(1, 2, { book: { retryAt: new Date(Date.now() + 5 * 864e5) } }).includes("It comes back in 5 days.")); });
const x = (level, right, i) => ({ topic: "T", kind: "mixed", deck: "d", i, level, right });
test("the result counts marks, what certainty cost and the wrong answers", () => {
  const one = result([x(3, true, 0), x(3, false, 1), x(2, true, 2), x(1, false, 3)]); assert.match(one, /\u22121 of 12 marks\./); assert.ok(one.includes("It cost 6 marks. Without it you would have 5.")); assert.ok(one.includes("2 wrong answers are now")); assert.ok(one.includes("Guessing, wrong, no cost"));
  const two = result([x(3, false, 0), x(3, false, 1)]); assert.ok(two.includes("2 answers you were certain about were wrong. They cost 12 marks.")); assert.ok(!two.includes("Without it"));
  const none_ = result([x(3, true, 0), x(2, false, 1)]); assert.ok(!none_.includes("certain about")); assert.ok(!result([x(3, false, 0)], "failed").includes("now in your mistake book"), "not said unless it is stored");
  assert.equal((result([x(3, true, 0), x(3, true, 1), x(3, true, 2), x(3, true, 3), x(3, false, 4)]).match(/data-low/g) || []).length, 0, "four in five is exactly the break-even"); assert.equal((result([x(3, true, 0), x(3, false, 1), x(1, false, 2)]).match(/data-low/g) || []).length, 1);
});
