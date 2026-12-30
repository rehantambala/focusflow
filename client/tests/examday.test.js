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
const show = (language, exam) => { store.set("ff.user", JSON.stringify({ language, exam, examDate, timezone, planStart: "2026-01-01" })); const warn = console.error; console.error = () => {}; try { return renderToStaticMarkup(h(Today)); } finally { console.error = warn; } };
const MESSAGE = "No session is planned for today. Take what you need to the centre and arrive early.";

for (const [language, words] of [["English", en], ["Hindi", hi], ["Telugu", te]])
  test(`exam day in ${language}: the headline is in the slate band and the message below it`, () => {
    const [band, below] = show(language, "GATE").split("</header>");
    assert.match(band, /class="hero" data-hero="slate"/, language); assert.ok(band.includes(`<span class="sr">${words["Exam day"]}</span>`), language);
    assert.ok(below?.includes(words[MESSAGE]), language); assert.ok(!band.includes(words[MESSAGE]), language);
    assert.ok(!`${band}${below}`.includes(words["Exam today"]), `${language}: the bar at the top already says it`);
    assert.match(band, /class="chip"[^>]*>GATE</, language);
  });
test("exam day: there is no chip without the name of an exam", () => { for (const exam of [undefined, "Other"]) { const html = show("English", exam); assert.match(html, /data-hero="slate"/); assert.doesNotMatch(html, /class="chip"/); } });
