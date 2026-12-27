// Everything that can be checked without a model call:  npm run verify
// Linters and unit tests for the three parts, the stand-in learner journey on spare ports, the bundle budget and the accessibility run.
// Prints a short table and writes docs/TEST_REPORT.md. Needs mongod on the path, and tests/browser/.venv for the accessibility run.
import { spawn, spawnSync } from "node:child_process"; import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib"; import { fileURLToPath } from "node:url"; import { join } from "node:path";
const root = fileURLToPath(new URL("..", import.meta.url)), rows = [];
const run = (cmd, args, dir = ".", env = {}) => { const r = spawnSync(cmd, args, { cwd: join(root, dir), env: { ...process.env, ...env }, encoding: "utf8", timeout: 600_000, maxBuffer: 1 << 26 });
  return { ok: r.status === 0, out: `${r.stdout || ""}\n${r.stderr || ""}` }; };
const last = (out, re) => [...out.matchAll(re)].pop()?.[1];
function step(name, f) { process.stderr.write(`… ${name}\n`); let ok = false, note = ""; try { ({ ok, note } = f()); } catch (e) { note = e.message.split("\n")[0]; } rows.push({ name, ok, note }); return ok; }
const lint = dir => () => { const r = run("npm", ["run", "lint"], dir); return { ok: r.ok && !/ warning /.test(r.out), note: r.ok ? "no errors" : "see npm run lint" }; };
const unit = dir => () => { const r = run("npm", ["test"], dir); return { ok: r.ok, note: `${last(r.out, /ℹ pass (\d+)/g) || 0} passed, ${last(r.out, /ℹ fail (\d+)/g) || 0} failed, ${last(r.out, /ℹ skipped (\d+)/g) || 0} skipped` }; };

step("server lint", lint("server")); step("server tests", unit("server"));
step("client lint", lint("client")); step("client tests", unit("client"));
step("agents tests", () => { const r = run(".venv/bin/python", ["-m", "unittest", "discover", "-s", "tests"], "agents"); return { ok: r.ok, note: `${last(r.out, /Ran (\d+) tests/g) || 0} run` }; });
step("journey (stand-in agents)", () => { const r = run(process.execPath, ["scripts/stub_e2e.mjs"]); return { ok: r.ok, note: `${(r.out.match(/^PASS/gm) || []).length} steps passed, ${(r.out.match(/^FAIL/gm) || []).length} failed` }; });
const built = step("client build", () => ({ ok: run("npm", ["run", "build"], "client").ok, note: "vite" }));
// Budgets are gzipped sizes, set a little above today's, so that growth is noticed.
step("bundle budget", () => { const dir = join(root, "client/dist/assets"), size = re => readdirSync(dir).filter(f => re.test(f)).reduce((n, f) => n + gzipSync(readFileSync(join(dir, f))).length, 0) / 1024;
  const parts = [["first script", size(/^index-.*\.js$/), 125], ["style sheet", size(/^index-.*\.css$/), 24], ["formatted text", size(/^rich-view-.*\.js$/), 140], ["landing motion", size(/^landing-motion-.*\.js$/), 100], ["ask your notes", size(/^Ask-.*\.js$/), 4]];
  return { ok: built && parts.every(([, now, max]) => now > 0 && now <= max), note: parts.map(([n, now, max]) => `${n} ${now.toFixed(0)}/${max} kB`).join(", ") }; });
const python = "tests/browser/.venv/bin/python";
if (!existsSync(join(root, python))) rows.push({ name: "accessibility", ok: false, note: "not run: tests/browser/.venv is missing" });
else {
  const port = 4300 + (process.pid % 200), preview = spawn("npx", ["vite", "preview", "--port", String(port), "--strictPort"], { cwd: join(root, "client"), stdio: "ignore", detached: true });
  await new Promise(r => setTimeout(r, 4000));
  step("accessibility (axe, 2 themes)", () => { const r = run(python, ["tests/browser/a11y.py"], ".", { BASE: `http://localhost:${port}/` });
    return { ok: r.ok, note: `${(r.out.match(/serious or critical: none/g) || []).length} of ${last(r.out, /^screens to check: (\d+)/gm) || "unknown"} screens without serious or critical findings` }; });
  try { process.kill(-preview.pid); } catch { preview.kill(); }
}
const commit = run("git", ["rev-parse", "--short", "HEAD"]).out.trim(), dirty = run("git", ["status", "--porcelain", "--untracked-files=no"]).out.trim() ? " with uncommitted changes" : "";
const today = new Date().toISOString().slice(0, 10), passed = rows.filter(r => r.ok).length;
console.log(`\n${"check".padEnd(30)}result  detail`); for (const r of rows) console.log(`${r.name.padEnd(30)}${r.ok ? "pass  " : "FAIL  "}  ${r.note}`);
console.log(`${passed} of ${rows.length} passed at ${commit}${dirty}.`);
writeFileSync(join(root, "docs/TEST_REPORT.md"), `# Test report\n\nWritten by \`npm run verify\` on ${today} (UTC), at commit \`${commit}\`${dirty}. No model was called.\n\n| Check | Result | Detail |\n|---|---|---|\n` +
  rows.map(r => `| ${r.name} | ${r.ok ? "pass" : "FAIL"} | ${r.note} |`).join("\n") + `\n\n${passed} of ${rows.length} passed. What these checks do not cover is listed in \`docs/STATUS.md\`.\n`);
process.exit(passed === rows.length ? 0 : 1);
