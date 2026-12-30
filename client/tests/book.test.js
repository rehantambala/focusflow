// The open book: what is on the page before an entry is turned over, and which entries can be answered.
import test, { after } from "node:test"; import assert from "node:assert/strict"; import { fileURLToPath } from "node:url";
import { createServer } from "vite"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
globalThis.history ||= {}; globalThis.location ||= { hash: "" }; globalThis.document = { documentElement: { dataset: {}, classList: { toggle() {} } } }; globalThis.matchMedia = () => ({ matches: false });
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: "custom", logLevel: "error" });
after(() => vite.close());
const { Book } = await vite.ssrLoadModule("/src/screens/Notebook.jsx"), warn = console.error, show = (items, eve) => { console.error = () => {}; try { return renderToStaticMarkup(h(Book, { eve, data: { items, counts: { total: items.length, open: items.filter(x => !x.clearedAt).length, due: items.filter(x => x.due).length, clearedThisWeek: 0, byCause: { concept: 1, careless: 0, misread: 0, formula: 0 } } } })); } finally { console.error = warn; } };
const entry = more => ({ id: "a", topic: "Paging", question: "Which scheme?", type: "nat", answer: 4096, chosenAnswer: 512, certainty: 3, cause: "concept", note: "A private note", retryAt: new Date(Date.now() + 3 * 864e5).toISOString(), correctStreak: 0, clearedAt: null, due: false, ...more });
test("an entry that is not due is read only, and its answer is not on the page before it is turned over", () => {
  const html = show([entry()]); assert.match(html, /Which scheme\?/); assert.match(html, /<s>.*512.*<\/s>/); assert.match(html, /Recall, then turn over/); assert.doesNotMatch(html, /4096|A private note|<input/);
});
test("an entry that is due is answered on the page, and the button waits for the answer", () => {
  const html = show([entry({ due: true, retryAt: new Date().toISOString() })]); assert.match(html, /<input[^>]*id="nat"/); assert.match(html, /<button[^>]*disabled[^>]*>.*Answer, then turn over/); assert.doesNotMatch(html, /4096/);
});
test("the rule of two right answers is what the page says", () => {
  assert.match(show([entry()]), /Not yet answered correctly\./); assert.match(show([entry({ correctStreak: 1 })]), /Right once since\. Once more, and it leaves the book\./); assert.match(show([entry({ correctStreak: 2, clearedAt: new Date().toISOString() })]), /Right twice in a row\. It has left the book\./);
});
test("the day before the exam offers no other study, and an empty book says so", () => {
  assert.doesNotMatch(show([entry({ due: true })], true), /#app\/(session|practice)/); assert.match(show([entry({ due: true })]), /#app\/session\?only=mistakes/); assert.match(show([]), /No mistakes yet/); assert.doesNotMatch(show([], true), /#app\/practice/);
});
