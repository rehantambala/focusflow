// Adds an author's portrait that the owner has already saved to disk. Nothing is ever downloaded.
//   node scripts/add_portrait.mjs <slug> <image file> --credit "..." --licence "..." --page "https://..."
// Writes client/public/authors/<slug>.webp (480x600) and <slug>@2x.webp (960x1200), each under 60 KB and without metadata,
// records the credit in client/src/data/quotes.json and rewrites docs/IMAGE_CREDITS.md.
import { createRequire } from "node:module"; import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url"; import { join } from "node:path";
const require = createRequire(new URL("../client/package.json", import.meta.url));
const HERE = fileURLToPath(new URL("..", import.meta.url)), LIMIT = 60 * 1024;
export const SIZES = [["", 480, 600], ["@2x", 960, 1200]];

export const credits = quotes => {
  const seen = new Map(quotes.filter(q => q.portrait).map(q => [q.slug, q]));
  return "# Image credits\n\nWritten by `scripts/add_portrait.mjs`. Each portrait was supplied by the owner; none was downloaded by the app or its scripts.\n\n" +
    (seen.size ? "| Author | File | Credit | Licence | Page |\n|---|---|---|---|---|\n" + [...seen.values()].sort((a, b) => a.slug.localeCompare(b.slug))
      .map(q => `| ${q.author} | \`${q.portrait}\` | ${q.credit} | ${q.licence} | ${q.pageUrl} |`).join("\n") + "\n" : "No portraits have been added.\n");
};

export async function addPortrait({ slug, file, credit, licence, page, root = HERE }) {
  const clean = v => String(v ?? "").replace(/[|\r\n]+/g, " ").trim();
  if (!clean(credit) || !clean(licence) || !clean(page)) throw new Error("A credit, a licence and the address of the file's page are all required.");
  if (!/^https?:\/\//.test(clean(page))) throw new Error("The page must be an address beginning with http.");
  const dataFile = join(root, "client/src/data/quotes.json"), quotes = JSON.parse(readFileSync(dataFile, "utf8"));
  const theirs = quotes.filter(q => q.slug === slug);
  if (!theirs.length) throw new Error(`No quotation is by "${slug}". See .claude/plan/PORTRAITS_TODO.md for the slugs.`);
  const sharp = require("sharp"), input = readFileSync(file), out = [];
  for (const [suffix, width, height] of SIZES) {
    let made;
    // Lower the quality until the file fits. sharp drops all metadata unless asked to keep it.
    for (let quality = 82; quality >= 30; quality -= 8) {
      made = await sharp(input, { limitInputPixels: 60e6 }).rotate().resize(width, height, { fit: "cover", position: "attention" }).webp({ quality, effort: 6 }).toBuffer();
      if (made.length < LIMIT) break;
    }
    if (made.length >= LIMIT) throw new Error(`The ${width}x${height} file cannot be brought under 60 KB. Use a less grainy image.`);
    out.push([`${slug}${suffix}.webp`, made]);
  }
  const folder = join(root, "client/public/authors"); mkdirSync(folder, { recursive: true }); mkdirSync(join(root, "docs"), { recursive: true });
  for (const [name, bytes] of out) writeFileSync(join(folder, name), bytes);
  for (const q of theirs) Object.assign(q, { portrait: `${slug}.webp`, credit: clean(credit), licence: clean(licence), pageUrl: clean(page) });
  writeFileSync(dataFile, JSON.stringify(quotes, null, 1) + "\n");
  writeFileSync(join(root, "docs/IMAGE_CREDITS.md"), credits(quotes));
  return out.map(([name, bytes]) => ({ name, bytes: bytes.length }));
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const [slug, file, ...rest] = process.argv.slice(2), opt = {};
  for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, "")] = rest[i + 1];
  if (!slug || !file) { console.error('Usage: node scripts/add_portrait.mjs <slug> <file> --credit "..." --licence "..." --page "<address>"'); process.exit(1); }
  try { for (const f of await addPortrait({ slug, file, ...opt })) console.log(`${f.name}: ${Math.round(f.bytes / 1024)} KB`); }
  catch (e) { console.error(e.message); process.exit(1); }
}
