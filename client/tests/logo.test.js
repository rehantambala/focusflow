import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
test("the icon files carry the same mark as the component", () => {
  const read = f => fs.readFileSync(new URL(f, import.meta.url), "utf8"), paths = s => [...s.matchAll(/ d="([^"]+)"/g)].map(m => m[1]), mark = paths(read("../src/ui/Logo.jsx"));
  assert.equal(mark.length, 2); for (const f of ["../public/favicon.svg", "../public/logo-mark.svg"]) assert.deepEqual(paths(read(f)), mark, f);
});
