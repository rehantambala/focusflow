import test from "node:test"; import assert from "node:assert/strict";
import { all } from "./lang/scan.mjs";
import en from "./lang/en.js"; import hi from "./lang/hi.js"; import te from "./lang/te.js";
const found = all(), ph = s => [...s.matchAll(/\{\w+\}/g)].map(m => m[0]).sort().join();
test("no hard-coded visible text on the seven screens", () => { assert.deepEqual(found.hard, []); });
test("every key used on the screens is in the English file", () => { for (const k of [...found.keys, ...found.top]) assert.ok(Object.hasOwn(en, k), k); });
test("Hindi and Telugu have exactly the English keys, with the same placeholders", () => {
  for (const d of [hi, te]) { assert.deepEqual(Object.keys(d).sort(), Object.keys(en).sort()); for (const k of Object.keys(en)) assert.equal(ph(d[k]), ph(k), k); } });
