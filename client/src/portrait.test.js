// The portrait pipeline, run on a plain colour image made here (no person) in a throw-away folder.
import assert from "node:assert/strict"; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path"; import { createRequire } from "node:module";
import { addPortrait, credits } from "../../scripts/add_portrait.mjs";
const sharp = createRequire(import.meta.url)("sharp"), root = mkdtempSync(join(tmpdir(), "ff-portrait-"));
try {
  mkdirSync(join(root, "client/src/data"), { recursive: true });
  writeFileSync(join(root, "client/src/data/quotes.json"), JSON.stringify([{ id: "x-1", slug: "x", author: "Example Author", portrait: null }]));
  const file = join(root, "fixture.jpg");
  await sharp({ create: { width: 1400, height: 1000, channels: 3, background: "#806040" } }).withMetadata({ exif: { IFD0: { Copyright: "fixture" } } }).jpeg().toFile(file);
  const full = { slug: "x", file, credit: "A | B", licence: "CC0", page: "https://example.org/file", root };
  for (const missing of ["credit", "licence", "page"]) await assert.rejects(addPortrait({ ...full, [missing]: " " }), /all required/);
  await assert.rejects(addPortrait({ ...full, slug: "nobody" }), /No quotation/);
  assert.ok(!existsSync(join(root, "client/public/authors")), "nothing is written when it refuses");
  const made = await addPortrait(full);
  assert.deepEqual(made.map(f => f.name), ["x.webp", "x@2x.webp"]); assert.ok(made.every(f => f.bytes < 60 * 1024));
  for (const [name, width, height] of [["x.webp", 480, 600], ["x@2x.webp", 960, 1200]]) {
    const m = await sharp(join(root, "client/public/authors", name)).metadata();
    assert.deepEqual([m.width, m.height, m.format, m.exif], [width, height, "webp", undefined]);
  }
  const [q] = JSON.parse(readFileSync(join(root, "client/src/data/quotes.json"), "utf8"));
  assert.deepEqual([q.portrait, q.licence, q.pageUrl], ["x.webp", "CC0", "https://example.org/file"]); assert.ok(q.credit.startsWith("A") && !q.credit.includes("|"));
  assert.match(readFileSync(join(root, "docs/IMAGE_CREDITS.md"), "utf8"), /Example Author \| `x\.webp` \| A +B \| CC0/);
  assert.match(credits([]), /No portraits have been added/);
} finally { rmSync(root, { recursive: true, force: true }); }
console.log("portrait tests passed");
