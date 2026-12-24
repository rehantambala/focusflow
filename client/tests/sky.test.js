import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { SKY_MS, STARS, starAt, buildSky } from "../src/theme/sky.js";

test("the change stays within 1.8 seconds, the clock's own being the slower", () => { assert.ok(SKY_MS.manual < SKY_MS.auto && SKY_MS.auto <= 1800); });

test("forty marks, spread across the sky and each finished before the change ends", () => {
  const stars = Array.from({ length: STARS }, (_, i) => starAt(i));
  assert.equal(STARS, 40); assert.equal(new Set(stars.map(s => `${s.left},${s.top}`)).size, 40); assert.equal(new Set(stars.map(s => s.delay)).size, 40);
  assert.ok(stars.every(s => s.left >= 0 && s.left <= 100 && s.top >= 0 && s.top <= 75 && s.delay + 900 <= SKY_MS.auto));
});

test("without a page there is no sky", () => { assert.equal(buildSky({ evening: true }), null); });

test("no animation name is defined twice: the later one would silently replace the earlier", () => {
  const names = [...readFileSync(new URL("../src/style.css", import.meta.url), "utf8").matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});
