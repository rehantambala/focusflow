import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
test("the two icon files carry the same mark", () => {
  const paths = f => [...fs.readFileSync(new URL(f, import.meta.url), "utf8").matchAll(/ d="([^"]+)"/g)].map(m => m[1]), mark = paths("../public/favicon.svg");
  assert.equal(mark.length, 2); assert.deepEqual(paths("../public/logo-mark.svg"), mark);
});
