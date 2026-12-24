import test from "node:test"; import assert from "node:assert/strict";
import { all } from "../src/lang/scan.mjs";
import en from "../src/lang/en.js"; import hi from "../src/lang/hi.js"; import te from "../src/lang/te.js";
const found = all(), ph = s => [...s.matchAll(/\{\w+\}/g)].map(m => m[0]).sort().join();
test("no hard-coded visible text on any screen", () => { assert.deepEqual(found.hard, []); });
test("every key used on the screens is in the English file", () => { for (const k of [...found.keys, ...found.top]) assert.ok(Object.hasOwn(en, k), k); });
test("Hindi and Telugu have exactly the English keys, with the same placeholders", () => {
  for (const d of [hi, te]) { assert.deepEqual(Object.keys(d).sort(), Object.keys(en).sort()); for (const k of Object.keys(en)) assert.equal(ph(d[k]), ph(k), k); } });
// One whole phrase per count, so a language can put the number where it belongs.
test("no key is a loose fragment that only makes sense beside an English neighbour", () => {
  const loose = Object.keys(en).filter(k => /^(and|of|or|is|was|were|are) |^[:;,.]|\b(is|was|were|are|and|of|the)$|·$/.test(k) && k !== "of {max} marks"); assert.deepEqual(loose, []); });
test("labels quoted inside a sentence keep their quotation marks in every language", () => {
  for (const k of Object.keys(en).filter(x => x.includes("“"))) for (const d of [hi, te]) assert.equal((d[k].match(/[“”]/g) || []).length, (k.match(/[“”]/g) || []).length, k); });
test("counts, server messages and dates read in the learner's language", async () => {
  const kept = globalThis.localStorage, m = new Map(); globalThis.localStorage = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
  try {
    const { loadLanguage, list, said, t, tn } = await import("../src/lib/i18n.js"), { examFlag, longDay } = await import("../src/lib/dates.js"), speak = language => m.set("ff.user", JSON.stringify({ language }));
    const one = "{n} answer you were sure about was incorrect.", many = "{n} answers you were sure about were incorrect.", moved = "Moved to 2026-12-18.", long = "That file has 412 pages. The limit is 300. Split it, then upload the parts.";
    await loadLanguage("Hindi"); await loadLanguage("Telugu");
    speak("English"); assert.equal(tn(1, one, many), "1 answer you were sure about was incorrect."); assert.equal(tn(3, one, many), "3 answers you were sure about were incorrect.");
    assert.equal(list(["A", "B", "C"]), "A, B and C"); assert.equal(said(moved), moved); assert.equal(examFlag(9), "Exam in 9 days");
    speak("Hindi"); assert.equal(tn(3, one, many), "जिन 3 उत्तरों पर आप निश्चित थे, वे ग़लत थे।"); assert.equal(said(moved), "2026-12-18 पर ले जाया गया।"); assert.match(said(long), /412 पृष्ठ .* 300/); assert.match(longDay("2026-12-16"), /दिसंबर/);
    speak("Telugu"); assert.equal(tn(3, one, many), "మీకు నమ్మకం ఉన్న 3 సమాధానాలు తప్పు."); assert.equal(said("A sentence nobody translated."), "A sentence nobody translated."); assert.equal(t("Why this card:"), "ఈ కార్డు ఎందుకు:"); assert.match(examFlag(9), /9 రోజులు/);
  } finally { globalThis.localStorage = kept; }
});
