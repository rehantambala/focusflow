// The state card, for "nothing yet" and "not now": the shared component, and where Plan and Progress use it.
import test, { after } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
import { createServer } from "vite"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
globalThis.history ||= {}; globalThis.location ||= { hash: "" }; globalThis.document = { documentElement: { dataset: {}, classList: { toggle() {} } } }; globalThis.matchMedia = () => ({ matches: false });
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: "custom", logLevel: "error" });
after(() => vite.close());
const { default: StateCard } = await vite.ssrLoadModule("/src/ui/StateCard.jsx"), read = f => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const show = (art, more = {}) => renderToStaticMarkup(h(StateCard, { art, title: "Head", text: "Words", action: h("a", { className: "tk" }, "Go"), ...more }));
test("each drawing is an inline picture of at most 1.5 kB, hidden from screen readers and coloured by the ground", () => {
  for (const art of ["passed", "late", "plan", "progress"]) { const svg = show(art).match(/<svg.*<\/svg>/s)[0];
    assert.ok(svg.length > 200 && Buffer.byteLength(svg) <= 1536, `${art}: ${svg.length}`); assert.match(svg, /^<svg[^>]*aria-hidden="true"/); assert.doesNotMatch(svg, /#[0-9a-f]{3}|<image|href/i, art); }
});
test("the headline is an h2 inside a page and an h1 where it is the page", () => { assert.match(show("plan"), /<h2 class="cap h1">Head</); assert.match(show("late", { as: "h1" }), /<h1[^>]* class="cap h1">Head</); });
test("Today, Plan and Progress all use it", () => { for (const [f, n] of [["Today", 2], ["Plan", 1], ["Progress", 1]]) assert.equal(read(`screens/${f}.jsx`).split("<StateCard ").length - 1, n, f); });
