import test from "node:test"; import assert from "node:assert/strict";
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
const { said, t, loadLanguage } = await import("../src/lib/i18n.js"); await loadLanguage("Hindi"); await loadLanguage("Telugu"); const { session } = await import("../src/lib/api.js");
test("English returns the key unchanged", () => { session.set({ language: "English" }); assert.equal(t("Today"), "Today"); });
test("Hindi and Telugu translate the shared controls", () => { session.set({ language: "Hindi" }); assert.equal(t("Practice"), "अभ्यास"); session.set({ language: "Telugu" }); assert.equal(t("Practice"), "అభ్యాసం"); });
test("an untranslated phrase falls back to English", () => { assert.equal(t("Some new sentence"), "Some new sentence"); });
test("the reason for a page with too large a picture is told in each language", () => { const why = "it holds a picture of 62 megapixels; the limit is 50";
  for (const [language, word] of [["Hindi", "मेगापिक्सेल"], ["Telugu", "మెగాపిక్సెల్"]]) { session.set({ language }); assert.ok(said(why).includes(word), language); assert.match(said(why), /62.*50/); } });
test("why no page of a file could be read is told in each language", async () => { const { unreadReason } = await import("../../server/intake/ingest.js");
  const all = ["it holds a picture of 62 megapixels; the limit is 50", "needed too much memory", "took longer than 30 seconds", "stopped the reader (exit 139)"].map(why => unreadReason([{ n: 1, text: "", route: "failed", why }]));
  assert.equal(new Set(all).size, 4); for (const [language, script] of [["Hindi", /[\u0900-\u097f]/], ["Telugu", /[\u0c00-\u0c7f]/]]) { session.set({ language }); for (const m of all) assert.match(said(m), script, m); }
  session.set({ language: "English" }); });
