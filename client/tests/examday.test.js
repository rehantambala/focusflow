// The Today screen on the day of the exam, rendered to markup in each language with a stand-in learner whose exam is today.
import test, { after } from "node:test"; import assert from "node:assert/strict"; import { fileURLToPath } from "node:url";
import { createServer } from "vite"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
import en from "../src/lang/en.js"; import hi from "../src/lang/hi.js"; import te from "../src/lang/te.js";
const store = new Map();
globalThis.history ||= {}; globalThis.location ||= { hash: "" }; globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
globalThis.matchMedia = () => ({ matches: false }); globalThis.document = { documentElement: { dataset: {}, classList: { toggle() {} } } };
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: "custom", logLevel: "error" });
after(() => vite.close());
const { default: Today } = await vite.ssrLoadModule("/src/screens/Today.jsx"), { loadLanguage } = await vite.ssrLoadModule("/src/lib/i18n.js"); await loadLanguage("Hindi"); await loadLanguage("Telugu");
// The learner lives where it is now about noon, so that the late-evening screen never replaces this one.
const now = new Date(), off = now.getUTCHours() - 12, timezone = `Etc/GMT${off < 0 ? off : `+${off}`}`, examDate = now.toISOString().slice(0, 10);
const show = (language, exam, name) => { store.set("ff.user", JSON.stringify({ name, language, exam, examDate, timezone, planStart: "2026-01-01" })); const warn = console.error; console.error = () => {}; try { return renderToStaticMarkup(h(Today)); } finally { console.error = warn; } };
const MESSAGE = "Congratulations on reaching this day. No session is set. Read each question twice, and begin with what you know.";

for (const [language, words] of [["English", en], ["Hindi", hi], ["Telugu", te]])
  test(`exam day in ${language}: the headline comes first, the message below it, and nothing to study`, () => {
    const [band, below] = show(language, "GATE").split("</h1>");
    assert.match(band, /<h1[^>]*class="cap"/, language); assert.ok(band.endsWith(words["Go well"]), language);
    assert.ok(below?.includes(words[MESSAGE]), language); assert.ok(!band.includes(words[MESSAGE]), language);
    assert.ok(below.includes(words["I have finished my examination"]), language); assert.doesNotMatch(below, /#app\/(session|practice|test)/, language);
  });
test("exam day: the first name is used when there is one, and a total that has not arrived is not shown", () => {
  const html = show("English", "GATE", "Asha Rao"); assert.match(html, />Go well, Asha<\/h1>/); assert.doesNotMatch(html, /You know these best/);
});
