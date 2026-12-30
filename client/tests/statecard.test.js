// The state card, for "nothing yet" and "not now": the shared component, and where Plan and Progress use it.
import test, { after } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
import { createServer } from "vite"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
globalThis.history ||= {}; globalThis.location ||= { hash: "" }; globalThis.document = { documentElement: { dataset: {}, classList: { toggle() {} } } }; globalThis.matchMedia = () => ({ matches: false });
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: "custom", logLevel: "error" });
after(() => vite.close());
const { default: StateCard, Failed, Missing } = await vite.ssrLoadModule("/src/ui/StateCard.jsx"), read = f => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const show = (on, more = {}) => renderToStaticMarkup(h(StateCard, { on, title: "Head", line: "Line", text: "Words", action: h("a", { className: "tk" }, "Go"), ...more }));
test("each message has one h1, its words, its action, and a drawing that is hidden from screen readers", () => {
  for (const on of ["load", "offline", "missing", "ended", "preparing", "room", "done", "notes", "book", "progress", "plan", "few"]) { const html = show(on); assert.equal(html.match(/<h1/g).length, 1, on); assert.match(html, /<h1[^>]*>Head<.*Line.*Words.*>Go</s, on);
    const svg = html.match(/<svg[^>]*class="bd"[^>]*>/)[0]; assert.match(svg, /aria-hidden="true"/, on); assert.doesNotMatch(svg, /aria-label|role=/, on); assert.doesNotMatch(html, /undefined|NaN/, on); }
});
test("a failure is announced, never gives the cause, and can be tried again", () => { const html = renderToStaticMarkup(h(Failed, { s: { error: "E11000 duplicate key", retry() {} } })); assert.match(html, /role="alert"/); assert.match(html, /Try again/); assert.doesNotMatch(html, /E11000/); });
test("an unknown address leads to Today and to Help", () => { const html = renderToStaticMarkup(h(Missing)); assert.match(html, /There is no such page/); assert.match(html, /#app\/today/); assert.match(html, /#app\/help/); assert.match(read("Shell.jsx"), /\}\[r\] \|\| Missing/); });
test("Plan and Progress use it", () => { for (const [f, n] of [["Plan", 1], ["Progress", 1]]) assert.equal(read(`screens/${f}.jsx`).split("<StateCard ").length - 1, n, f); });
