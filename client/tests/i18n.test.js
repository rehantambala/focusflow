import test from "node:test"; import assert from "node:assert/strict";
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
const { said, t, loadLanguage } = await import("../src/lib/i18n.js"); await loadLanguage("Hindi"); await loadLanguage("Telugu"); const { session } = await import("../src/lib/api.js");
test("English returns the key unchanged", () => { session.set({ language: "English" }); assert.equal(t("Today"), "Today"); });
test("Hindi and Telugu translate the shared controls", () => { session.set({ language: "Hindi" }); assert.equal(t("Practice"), "अभ्यास"); session.set({ language: "Telugu" }); assert.equal(t("Practice"), "అభ్యాసం"); });
test("an untranslated phrase falls back to English", () => { assert.equal(t("Some new sentence"), "Some new sentence"); });
test("the reason for a page with too large a picture is told in each language", () => { const why = "it holds a picture of 62 megapixels; the limit is 50";
  for (const [language, word] of [["Hindi", "मेगापिक्सेल"], ["Telugu", "మెగాపిక్సెల్"]]) { session.set({ language }); assert.ok(said(why).includes(word), language); assert.match(said(why), /62.*50/); } });
