// Measures every file in tests/fixtures/real/ with the local reading engine only (agents/extract.py): no model, no network.
// Writes .claude/plan/DOC_MEASURE.md. Tokens are estimated as characters / 4 and are marked as estimates.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
import { chunkPages, groupChunks, estimateCalls, LIMITS } from "../server/intake/ingest.js";

const dir = "tests/fixtures/real", python = "agents/.venv/bin/python", rows = [], work = mkdtempSync(join(tmpdir(), "measure-"));
const stats = xs => { const s = [...xs].sort((a, b) => a - b), at = q => s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0; return { min: s[0] ?? 0, median: at(0.5), max: s.at(-1) ?? 0 }; };
for (const name of readdirSync(dir).filter(n => !n.startsWith(".")).sort()) {
  const ext = extname(name).slice(1).toLowerCase(), out = join(work, "out.json");
  try { execFileSync(python, ["agents/extract.py", "read", ext, join(dir, name), out], { cwd: process.cwd(), stdio: ["ignore", "ignore", "pipe"], timeout: 600_000 }); }
  catch (e) { rows.push({ name, error: String(e.stderr || e.message).slice(-200) }); continue; }
  const r = JSON.parse(readFileSync(out, "utf8"));
  if (r.error) { rows.push({ name, error: r.error }); continue; }
  const unit = r.unit || "page", pages = r.pages, total = r.of ?? pages.length, by = {};
  for (const p of pages) by[p.route] = (by[p.route] || 0) + 1;
  const chars = pages.reduce((n, p) => n + (p.text || "").length, 0), size = LIMITS.groupChars;
  const parts = chunkPages(pages, unit), groups = groupChunks(parts, size), calls = estimateCalls(pages, { unit });
  rows.push({ name, unit, total, by, chars, tokens: Math.round(chars / 4), parts: parts.length, groups: groups.map(g => g.text.length), calls, size, covered: pages.length });
}
rmSync(work, { recursive: true, force: true });
const n = x => x.toLocaleString("en-GB"), method = { local: "text layer", layout: "layout", ocr: "OCR", model: "model", weak: "needs model", failed: "unreadable" };
let md = `# Document measurement\n\nMade by \`node scripts/measure_docs.mjs\` on ${new Date().toISOString().slice(0, 10)}. The reading engine only (\`agents/extract.py\`): no model call was made.\nTokens are estimated as characters / 4 (UNVERIFIED against the model's own count). Group size now: ${n(LIMITS.groupChars)} characters.\n\n`;
for (const r of rows) {
  if (r.error) { md += `## ${r.name}\n\nNot measured: ${r.error}\n\n`; continue; }
  const g = stats(r.groups), sum = Object.values(r.by).reduce((a, b) => a + b, 0);
  md += `## ${r.name}\n\n| Item | Value |\n|---|---|\n| Units | ${r.total} ${r.unit}s (${sum} read, sum of methods ${sum === r.total ? "equals" : "DOES NOT equal"} the total) |\n| Methods | ${Object.entries(r.by).map(([k, v]) => `${method[k] || k}: ${v}`).join("; ")} |\n| Characters | ${n(r.chars)} |\n| Tokens (estimate) | ${n(r.tokens)} |\n| Parts | ${r.parts} |\n| Groups | ${r.groups.length} |\n| Characters per group (min / median / max) | ${n(g.min)} / ${n(g.median)} / ${n(g.max)} |\n| Tokens per group, estimate (min / median / max) | ${n(Math.round(g.min / 4))} / ${n(Math.round(g.median / 4))} / ${n(Math.round(g.max / 4))} |\n| Expected model calls | ${r.calls.total} (${r.calls.reading} reading, ${r.calls.groups} groups, 1 check, 1 tagging) |\n\n`;
}
md += `## Starting values chosen from this measurement

- Input per call: \`GROUP_CHARS\` = 40,000 characters (about 10,000 tokens, estimated). The earlier 120,000 gave 3 groups of about 110,000 characters (about 27,000 tokens) for the dissertation, so each answer had to cover far more text and a timeout lost a third of the file.
- Cards per call: \`CARDS_PER_CALL\` = 8 cards and half as many questions, so one answer stays short.
- A timeout cuts the group in half, at most twice, never below 4,000 characters. The agents service scales each call's time limit to the input size (45 s plus 0.9 s for every 1,000 characters, at most 150 s).
- With these values the calls for a file are two for each group, one second check and the tagging calls; the limit for one file (\`MAX_UPLOAD_CALLS\`) is ${LIMITS.calls}.
- Not measured here: how long the model takes on a group of this size. That needs the live run (\`scripts/smoke_live.mjs --file\`).
`;
writeFileSync(".claude/plan/DOC_MEASURE.md", md); console.log(md);
