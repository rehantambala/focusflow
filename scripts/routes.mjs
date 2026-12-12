// Rewrites the route table in docs/BACKEND.md from the code, so the table cannot drift from it.
// Usage, from the project root: node scripts/routes.mjs          (--check fails if the table is out of date)
import { readFileSync, writeFileSync } from "node:fs";
const at = f => new URL("../" + f, import.meta.url), read = f => readFileSync(at(f), "utf8");
const START = "<!-- routes:start -->", END = "<!-- routes:end -->";
const rows = [];
read("server/index.js").split("\n").forEach((line, i) => { const m = /^app\.(get|post|patch|put|delete)\("([^"]+)",\s*(.*)$/.exec(line); if (!m) return;
  const [, method, path, rest] = m, before = rest.split(/(?:async )?\(q, r/)[0];
  const who = /\bguard\b/.test(before) ? "signed in" : /\bauth\b/.test(before) ? "signed in" : "public";
  const limits = [...new Set(before.match(/\b(?:\w+Limit|\w*[Ll]imiter|signInBy\w+|registerByIp)\b/g) || [])];
  rows.push(["API", method.toUpperCase(), path, who, limits.join(", ") || (/\bguard\b/.test(before) ? "perUser" : "none"), `server/index.js:${i + 1}`]); });
read("agents/service.py").split("\n").forEach((line, i) => { const m = /^@app\.(get|post)\("([^"]+)"(.*)$/.exec(line); if (!m) return;
  rows.push(["Agents", m[1].toUpperCase(), m[2], m[3].includes("Depends(allowed)") ? "agents token" : "public", "one job slot per model call", `agents/service.py:${i + 1}`]); });
const table = ["| Service | Method | Path | Who | Limit | Source |", "|---|---|---|---|---|---|", ...rows.map(r => `| ${r[0]} | ${r[1]} | \`${r[2]}\` | ${r[3]} | ${r[1] === "GET" && r[0] === "Agents" ? "none" : r[4]} | ${r[5]} |`)].join("\n");
const doc = read("docs/BACKEND.md"), a = doc.indexOf(START), b = doc.indexOf(END);
if (a < 0 || b < 0) throw new Error("docs/BACKEND.md has lost its route markers");
const next = doc.slice(0, a + START.length) + "\n" + table + "\n" + doc.slice(b);
if (process.argv.includes("--check")) { console.log(next === doc ? "route table is current" : "route table is out of date: run node scripts/routes.mjs"); process.exit(next === doc ? 0 : 1); }
writeFileSync(at("docs/BACKEND.md"), next); console.log(`${rows.length} routes written`);
