// The Progress screen for each exam, rendered to markup from stand-in answers of the API.
import test, { after } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
import { createServer } from "vite"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
import { PROFILES, RULES } from "../../server/study/exams.js"; import { sectionCells, share, tally, weakestFirst } from "../src/lib/heat.js"; import { scan } from "../src/lang/scan.mjs";
import en from "../src/lang/en.js"; import hi from "../src/lang/hi.js"; import te from "../src/lang/te.js";
let reduced = false; const store = new Map();
globalThis.history ||= {}; globalThis.location ||= { hash: "" }; globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
globalThis.matchMedia = q => ({ matches: /reduced-motion/.test(q) && reduced }); globalThis.document = { documentElement: { dataset: {}, classList: { toggle() {} } } };
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: "custom", logLevel: "error" });
after(() => vite.close());
const { View, Weakest } = await vite.ssrLoadModule("/src/screens/Progress.jsx"), src = fs.readFileSync(new URL("../src/screens/Progress.jsx", import.meta.url), "utf8");
const syllabus = id => JSON.parse(fs.readFileSync(new URL(`../../server/study/syllabus/${id}.2027.json`, import.meta.url), "utf8"));
const text = html => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

// The syllabus as /analysis gives it. The first chapters have answers: one right in five, two in five, and so on.
const analysis = id => { if (!id) return { syllabus: null, subjects: [], units: [], weak: [], other: [1, 2, 3, 4].map(n => ({ id: "Topic " + n, title: "Topic " + n, attempts: 5, correct: n, confidentErrors: 0, accuracy: n / 5 })) };
  const s = syllabus(id); return { syllabus: id, subjects: s.subjects, weak: [], other: [], units: s.units.map((u, i) => ({ id: u.id, subject: u.subject, title: u.title, attempts: i < 5 ? 5 : 0, correct: i < 5 ? 5 - i : 0, confidentErrors: 0, accuracy: i < 5 ? (5 - i) / 5 : null })) }; };
// The exam as GET /api/progress/exam gives it: each subject once, with its marks.
const summary = (key, name, latestMock) => { const p = PROFILES[key], by = new Map(); for (const x of p?.sections || []) by.set(x.subject, (by.get(x.subject) || 0) + (x.marks ?? x.count * x.correct));
  return { exam: { key, name, totalMarks: p?.totalMarks ?? null, durationMinutes: p?.durationMin ?? null, sections: [...by].map(([n, marks]) => ({ name: n, marks })) }, latestMock }; };
const MOCK = { takenAt: "2026-12-20T10:00:00.000Z", netMarks: 21.3333, maxMarks: 41, correct: 6, wrong: 37, unattempted: 19 };
const EXAMS = { "JEE Main": ["JEE_MAIN", "jee_main", RULES.JEE_MAIN], NEET: ["NEET", null, RULES.NEET], GATE: ["GATE", "gate_cs", RULES.GATE], "University semester": ["generic", null, RULES.generic],
  "JEE Advanced": ["JEE_ADVANCED", null, { id: "JEE_ADVANCED", line: "Marking: not yet published." }] };
const show = (name, { mock = MOCK, rows = [{ topic: "T", correct: 3, total: 5, confidentWrong: 1 }], still = false, language = "English", change = a => a } = {}) => { const [key, id, rule] = EXAMS[name];
  store.set("ff.user", JSON.stringify({ language, scoring: { id: rule.id, line: rule.line, provisional: rule.provisional } })); reduced = still; const warn = console.error; console.error = () => {};
  const cal = [{ level: 1, n: 4, right: 1 }, { level: 2, n: 0, right: 0 }, { level: 3, n: 10, right: 9 }], a = rows.length ? analysis(id) : { ...analysis(id), other: [], units: analysis(id).units.map(u => ({ ...u, attempts: 0, correct: 0, accuracy: null })) };
  try { return renderToStaticMarkup(h(View, { data: [rows, cal, null, change(a), [], summary(key, name, mock)], retry() {} })); } finally { console.error = warn; } };

test("each exam has its own header and marking rule, and only the blocks its profile supports", () => {
  for (const [name, [key, , rule]] of Object.entries(EXAMS)) { const html = show(name), words = text(html), paper = !!PROFILES[key]?.totalMarks;
    assert.match(html, new RegExp(`data-exam="${key}"`)); assert.match(html, new RegExp(`pg-exam">${name}<`)); assert.ok(words.includes(rule.line), name);
    for (const s of ["Latest mock test", "Paper total", "practice marks, not a prediction", "Where marks are lost", "The paper, section by section"]) assert.equal(words.includes(s), paper, `${name}: ${s}`);
    for (const s of ["Weakest first", "How sure you were, and how right", "Practise the weakest chapters", "View as a table"]) assert.ok(words.includes(s), `${name}: ${s}`);
    if (paper) { assert.match(html, new RegExp(`pg-big">${PROFILES[key].totalMarks}<`)); assert.match(words, /21\.33 .*of 41 marks/); assert.match(html, /pg-big">37<.*pg-big">19</); } }
});
test("the provisional text shows only when the account data flags it", () => {
  for (const [name, [, , rule]] of Object.entries(EXAMS)) assert.equal(text(show(name)).includes("provisional pattern"), !!rule.provisional, name);
  assert.ok(EXAMS.NEET[2].provisional);
});
test("without a mock test the hero gives no number and leads to Practice", () => {
  const words = text(show("NEET", { mock: null })), html = show("NEET", { mock: null }); assert.match(words, /A mock test fills this in/); assert.match(html, /class="lk" href="#app\/practice">Go to Practice</);
  assert.doesNotMatch(words, /Where marks are lost|not a prediction/);
});
test("GATE sections are matched by exact title only", () => {
  const a = analysis("gate_cs"), of = (names, x = a) => sectionCells(names.map(name => ({ name })), x).map(s => s.cells?.map(c => c.id) ?? null), names = ["General Aptitude", "Engineering Mathematics", "Computer Science"];
  const [ga, em, cs] = of(names); assert.deepEqual(ga, a.units.filter(u => u.subject === "ga").map(u => u.id)); assert.deepEqual(em, ["gate-cs-01"]); assert.equal(cs.length, a.units.filter(u => u.subject === "cs").length - 1); assert.ok(!cs.includes("gate-cs-01"));
  assert.deepEqual(of(["ENGINEERING mathematics"]), [["gate-cs-01"]]); assert.deepEqual(of(["Engineering Maths", "Mathematics", "Aptitude"]), [null, null, null]);
  assert.deepEqual(of(names, analysis(null)), [null, null, null]); assert.deepEqual(of(["Mathematics", "Physics", "Chemistry"], analysis("jee_main")).map(x => x.length), ["mathematics", "physics", "chemistry"].map(s => analysis("jee_main").units.filter(u => u.subject === s).length));
  assert.deepEqual(tally([{ correct: 1, attempts: 2 }, { correct: 2, attempts: 3 }]), { correct: 3, attempts: 5 }); assert.equal(share(1, 4), 25); assert.equal(share(0, 0), 0);
});
test("a section with no chapter is an outline with words and no bar", () => {
  const strip = html => html.match(/<ul class="pg-strip">.*?<\/ul>/s)[0], n = (s, re) => (s.match(re) || []).length;
  const neet = strip(show("NEET")); assert.equal(n(neet, /not tracked yet/g), 3); assert.equal(n(neet, /progressbar/g), 0);
  const gate = strip(show("GATE")); assert.equal(n(gate, /not tracked yet/g), 0); assert.equal(n(gate, /progressbar/g), 3);
  const cut = strip(show("GATE", { change: a => ({ ...a, units: a.units.filter(u => u.id !== "gate-cs-01") }) })); assert.equal(n(cut, /not tracked yet/g), 1); assert.equal(n(cut, /progressbar/g), 2);
});
test("chapters are weakest first and three of them say Revise first", () => {
  for (const name of Object.keys(EXAMS)) { const list = show(name).match(/<ol.*?<\/ol>/s)[0], pcs = [...list.matchAll(/pg-pc">(\d+)%/g)].map(m => +m[1]); assert.deepEqual(pcs, [...pcs].sort((a, b) => a - b)); assert.ok(pcs.length > 3);
    assert.deepEqual([...list.matchAll(/<li.*?<\/li>/gs)].map(m => /Revise first/.test(m[0])), pcs.map((_, i) => i < 3)); }
  assert.deepEqual(weakestFirst({ units: [{ id: 1, attempts: 2, accuracy: .5 }, { id: 2, attempts: 0, accuracy: null }], other: [{ id: 3, attempts: 4, accuracy: .5 }] }).map(c => c.id), [3, 1]);
});
// The list with its button pressed `clicks` times. A state change made while rendering is applied before the markup is returned.
const pressed = (n, clicks = 0) => { const list = Array.from({ length: n }, (_, i) => ({ id: "c" + i, title: "Chapter " + i, attempts: 20, correct: i, confidentErrors: 0, accuracy: i / 20 })); let left = clicks;
  const Press = () => { const el = Weakest({ list }); if (left) { left--; el.props.children.find(c => c?.type === "button").props.onClick(); } return el; };
  store.set("ff.user", JSON.stringify({ language: "English" })); const html = renderToStaticMarkup(h(Press));
  return { html, rows: (html.match(/<li/g) || []).length, button: html.match(/<button[^>]*>[^<]*<\/button>/)?.[0] }; };
test("twelve chapters show eight, and the button shows the rest and hides them again", () => {
  const closed = pressed(12), open = pressed(12, 1), again = pressed(12, 2), id = closed.html.match(/<ol[^>]* id="([^"]+)"/)[1];
  assert.equal(closed.rows, 8); assert.match(closed.button, /type="button".*aria-expanded="false".*>Show all 12 chapters</); assert.ok(closed.button.includes(`aria-controls="${id}"`));
  assert.equal(open.rows, 12); assert.match(open.button, /aria-expanded="true".*>Show fewer</); assert.equal(again.rows, 8); assert.match(again.button, />Show all 12 chapters</);
  assert.equal((open.html.match(/Revise first/g) || []).length, 3);
});
test("eight chapters or fewer have no button", () => {
  for (const n of [5, 8]) { assert.equal(pressed(n).rows, n); assert.equal(pressed(n).button, undefined); } assert.equal(pressed(9).rows, 8); assert.ok(pressed(9).button);
});
test("only the rows asked for move, ten steps at most, and not under reduced motion", () => {
  assert.doesNotMatch(pressed(12).html, /pg-new/); assert.equal((pressed(24, 1).html.match(/class="pg-new"/g) || []).length, 16);
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8"), rules = css.split("\n").filter(l => l.includes(".pg-new"));
  assert.equal(rules.length, 1); assert.match(rules[0], /^html\.fx .*ff-rise.*min\(var\(--n\),9\) \* 40ms/);
});
test("the Telugu name of General Aptitude, and the two new strings in all three languages", () => {
  assert.equal(te["General Aptitude"], "జనరల్ ఆప్టిట్యూడ్");
  for (const k of ["Show all {n} chapters", "Show fewer"]) { assert.ok(en[k] && hi[k] && te[k], k); assert.notEqual(hi[k], k); assert.notEqual(te[k], k); }
});
test("the empty state says what will appear and invents nothing", () => {
  for (const name of Object.keys(EXAMS)) { const html = show(name, { mock: null, rows: [] }), words = text(html); assert.match(words, /No practice evidence yet\..*Your chapters, the weakest first.*How sure you were, and how right.*Go to Practice/); assert.match(html, /ff-rise/);
    assert.doesNotMatch(html, /progressbar|pg-pc|pg-big/); assert.doesNotMatch(words.replace(EXAMS[name][2].line, ""), /\d/); }
});
test("reduced motion shows the same content at once", () => {
  const plain = s => s.replace(/;?animation:[^;"]*/g, "").replace(/ style=""/g, "");
  for (const name of Object.keys(EXAMS)) for (const o of [{}, { mock: null, rows: [] }]) { const still = show(name, { ...o, still: true }); assert.doesNotMatch(still, /animation/); assert.equal(still, plain(show(name, o))); }
});
test("the refile button is present where there is a syllabus, with or without answers", () => {
  for (const [name, [, id]] of Object.entries(EXAMS)) for (const o of [{}, { mock: null, rows: [] }]) assert.equal(text(show(name, o)).includes("File cards under the syllabus"), !!id, name);
});
test("no exam number is written in the screen", () => {
  const numbers = new Set(Object.values(PROFILES).flatMap(p => [p.totalMarks, p.durationMin, p.questions, p.year, ...(p.sections || []).flatMap(s => [s.count, s.marks])]).filter(n => n >= 10));
  for (const m of src.replace(/\d*fr\b/g, "").matchAll(/(?<![\w.#])\d+(?![\w.])/g)) assert.ok(!numbers.has(+m[0]), m[0]); assert.doesNotMatch(src, /[+-]4\b|1\/3/);
});
test("every string exists in English, Hindi and Telugu, and the screen is shown in them", () => {
  const { keys, hard } = scan("screens/Progress.jsx"), names = Object.values(PROFILES).flatMap(p => (p.sections || []).map(s => s.subject)); assert.deepEqual(hard, []); assert.ok(keys.includes("not tracked yet"));
  for (const k of [...keys, ...names]) for (const d of [en, hi, te]) assert.ok(d[k], k);
  for (const k of ["not tracked yet", "Revise first", "provisional pattern"]) for (const d of [hi, te]) assert.notEqual(d[k], k);
});
