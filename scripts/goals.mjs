// Runs the unit tests named in docs/GOALS.md and prints one line per goal.
// Usage, from the project root: node scripts/goals.mjs
// Result: pass or FAIL for the unit tests of a row; "not run" when its only proof needs a running stack or a browser; UNVERIFIED when it has none.
import { readFileSync, existsSync } from "node:fs"; import { spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url"; import path from "node:path";
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const rows = readFileSync(path.join(ROOT, "docs/GOALS.md"), "utf8").split("\n").filter(l => /^\| [SFU]\d+ /.test(l))
  .map(l => { const [, id, item, status, proof] = l.split("|").map(x => x.trim()); return { id, item, status, files: [...proof.matchAll(/`([^`]+)`/g)].map(m => m[1]) }; });
const command = f => /^server\/tests\/.*\.test\.mjs$/.test(f) ? [process.execPath, ["--test", f.slice(7)], "server"]
  : /^client\/src\/.*\.test\.js$/.test(f) ? [process.execPath, ["--test", f.slice(7)], "client"]
  : /^agents\/tests\/test_\w+\.py$/.test(f) ? [".venv/bin/python", ["-m", "unittest", "discover", "-s", "tests", "-p", path.basename(f)], "agents"] : null;
const done = new Map();
const run = f => { if (done.has(f)) return done.get(f); const c = command(f);
  const out = !existsSync(path.join(ROOT, f)) ? "FAIL" : !c ? null : spawnSync(c[0], c[1], { cwd: path.join(ROOT, c[2]), stdio: "ignore", timeout: 300000 }).status === 0 ? "pass" : "FAIL";
  done.set(f, out); return out; };
let failed = 0;
const lines = rows.map(r => { const got = r.files.map(run).filter(Boolean);
  const result = !r.files.length ? "UNVERIFIED" : got.includes("FAIL") ? "FAIL" : got.length ? "pass" : "not run";
  failed += result === "FAIL";
  return `${r.id.padEnd(3)} ${result.padEnd(10)} ${r.status.padEnd(21)} ${r.item.slice(0, 40)}`; });
const tally = rows.reduce((t, r) => ((t[r.status] = (t[r.status] || 0) + 1), t), {});
console.log([...lines.slice(0, 23), `${rows.length} goals; ${Object.entries(tally).map(([k, v]) => `${v} ${k}`).join(", ")}; ${failed} failing`].join("\n"));
process.exit(failed || !rows.length ? 1 : 0);
