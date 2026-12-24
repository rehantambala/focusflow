import test from "node:test"; import assert from "node:assert/strict";
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
const { t, loadLanguage } = await import("../src/lib/i18n.js"); await loadLanguage("Hindi"); await loadLanguage("Telugu"); const { session } = await import("../src/lib/api.js");
test("English returns the key unchanged", () => { session.set({ language: "English" }); assert.equal(t("Today"), "Today"); });
test("Hindi and Telugu translate the shared controls", () => { session.set({ language: "Hindi" }); assert.equal(t("Practice"), "अभ्यास"); session.set({ language: "Telugu" }); assert.equal(t("Practice"), "అభ్యాసం"); });
test("an untranslated phrase falls back to English", () => { assert.equal(t("Some new sentence"), "Some new sentence"); });
