import test from "node:test"; import assert from "node:assert/strict";
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
const { t } = await import("./i18n.js"); const { session } = await import("./api.js");
test("English returns the key unchanged", () => { session.set({ language: "English" }); assert.equal(t("Today"), "Today"); });
test("Hindi and Telugu translate the shared controls", () => { session.set({ language: "Hindi" }); assert.equal(t("Practice"), "अभ्यास"); session.set({ language: "Telugu" }); assert.equal(t("Practice"), "అభ్యాసం"); });
test("an untranslated phrase falls back to English", () => { assert.equal(t("Some new sentence"), "Some new sentence"); });
test("Hindi and Telugu cover exactly the same keys", async () => { const src = (await import("fs")).readFileSync(new URL("./i18n.js", import.meta.url), "utf8");
  const keys = l => [...(l === "Hindi" ? src.split("Hindi: {")[1].split("Telugu: {")[0] : src.split("Telugu: {")[1].split("export const")[0]).matchAll(/(?:^|[,{\s])"?([A-Za-z? ]+)"?: "/g)].map(m => m[1].trim()).sort();
  assert.deepEqual(keys("Hindi"), keys("Telugu")); });
