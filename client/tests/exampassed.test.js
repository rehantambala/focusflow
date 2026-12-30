// The Today screen after the exam date: what it offers, how the next date is saved, and which figures are left out.
import test, { after, afterEach } from "node:test"; import assert from "node:assert/strict"; import { fileURLToPath } from "node:url";
import { createServer } from "vite"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
import en from "../src/lang/en.js"; import hi from "../src/lang/hi.js"; import te from "../src/lang/te.js";
const store = new Map();
globalThis.history ||= {}; globalThis.location ||= { hash: "" }; globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
globalThis.matchMedia = () => ({ matches: false }); globalThis.document = { documentElement: { dataset: {}, classList: { toggle() {} } } };
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: "custom", logLevel: "error" });
after(() => vite.close());
const { default: Today, Figures, saveExamDate } = await vite.ssrLoadModule("/src/screens/Today.jsx"), { loadLanguage } = await vite.ssrLoadModule("/src/lib/i18n.js"); await loadLanguage("Hindi"); await loadLanguage("Telugu");
const quiet = f => { const kept = console.error; console.error = () => {}; try { return f(); } finally { console.error = kept; } }, markup = (C, props) => quiet(() => renderToStaticMarkup(h(C, props)));
const OLD = "2026-01-10", learner = language => store.set("ff.user", JSON.stringify({ language, exam: "GATE", examDate: OLD, timezone: "Asia/Kolkata", planStart: "2025-12-01" }));
const real = globalThis.fetch; afterEach(() => { globalThis.fetch = real; });
const WEAK = [{ id: "os", topic: "Operating System", attempts: 6, correct: 1, accuracy: .167, confidentErrors: 1 }];

for (const [language, words] of [["English", en], ["Hindi", hi], ["Telugu", te]])
  test(`after the exam in ${language}: a date field, a way to go on and two links`, () => {
    learner(language); const html = markup(Today);
    for (const k of ["Your exam has passed", "Save", "Keep revising", "Progress", "Mistake book"]) assert.ok(html.includes(words[k]), k);
    assert.match(html, /<label[^>]*for="nd"/); assert.match(html, /<input[^>]*id="nd"/); assert.match(html, /type="submit"/);
    assert.match(html, /href="#app\/session\?new=1&amp;minutes=25&amp;mode=recall"/); assert.match(html, /href="#app\/progress"/); assert.match(html, /href="#app\/notebook"/);
  });
test("the next date goes to the settings route, and the stored learner is the one sent back", async () => {
  learner("English"); const sent = [], user = { language: "English", exam: "GATE", examDate: "2027-02-06T00:00:00.000Z" };
  globalThis.fetch = async (url, o) => { sent.push([url, o.method, JSON.parse(o.body)]); return new Response(JSON.stringify({ user }), { status: 200 }); };
  await saveExamDate("2027-02-06"); assert.equal(sent.length, 1); const [url, method, body] = sent[0];
  assert.deepEqual([url, method, body.examDate, Object.keys(body).sort()], ["/api/me", "PATCH", "2027-02-06", ["examDate", "timezone"]]);
  assert.deepEqual(JSON.parse(store.get("ff.user")), user);
});
test("no date sends nothing, and a refused date leaves the learner as they were", async () => {
  learner("English"); let calls = 0; globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ error: "Choose an exam date that is today or later." }), { status: 400 }); };
  await assert.rejects(saveExamDate(""), { message: "Choose your exam date." }); assert.equal(calls, 0);
  await assert.rejects(saveExamDate("2026-01-11"), { message: "Choose an exam date that is today or later." }); assert.equal(JSON.parse(store.get("ff.user")).examDate, OLD);
});
test("a figure with no data is left out", () => {
  learner("English"); assert.equal(markup(Figures, { due: 0, weak: [] }), ""); assert.equal(markup(Figures, {}), "");
  const cards = markup(Figures, { due: 3, weak: [] }); assert.match(cards, /cards due today/); assert.match(cards, /<dd>3<\/dd>/); assert.doesNotMatch(cards, /Topics to work on first/);
  const topics = markup(Figures, { due: 0, weak: WEAK }); assert.match(topics, /Operating System/); assert.match(topics, /17% right so far\./); assert.doesNotMatch(topics, /due today/);
  assert.match(markup(Figures, { due: 1, weak: [] }), /card due today/);
});
