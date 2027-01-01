// Everything that can be checked without a model call:  npm run verify
// Linters and unit tests for the three parts, the stand-in learner journey on spare ports, the bundle budget and the accessibility run.
// Prints a short table and writes docs/TEST_REPORT.md. Needs mongod on the path, and tests/browser/.venv for the accessibility run.
import { spawn } from "node:child_process"; import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib"; import { fileURLToPath } from "node:url"; import { join } from "node:path";
const root = fileURLToPath(new URL("..", import.meta.url)), rows = [];
// Resolves when the command ends, or is stopped after ten minutes, which counts as a failure.
const run = (cmd, args, dir = ".", env = {}) => new Promise(done => { let out = ""; const c = spawn(cmd, args, { cwd: join(root, dir), env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }), late = setTimeout(() => c.kill("SIGKILL"), 600_000);
  for (const s of [c.stdout, c.stderr]) { s.setEncoding("utf8"); s.on("data", d => { out += d; }); }
  c.on("error", e => { clearTimeout(late); done({ ok: false, out: e.message }); }); c.on("close", code => { clearTimeout(late); done({ ok: code === 0, out }); }); });
const last = (out, re) => [...out.matchAll(re)].pop()?.[1];
// The table keeps the order in which the steps are written, whatever order they end in.
async function step(name, f) { process.stderr.write(`… ${name}\n`); const row = { name, ok: false, note: "" }; rows.push(row); try { Object.assign(row, await f()); } catch (e) { row.note = e.message.split("\n")[0]; } return row.ok; }
// Runs `f` over a list, `n` at a time.
const some = async (list, n, f) => { const left = [...list], out = []; await Promise.all(Array.from({ length: n }, async () => { while (left.length) out.push(await f(left.shift())); })); return out; };
const lint = dir => async () => { const r = await run("npm", ["run", "lint"], dir); return { ok: r.ok && !/ warning /.test(r.out), note: r.ok ? "no errors" : "see npm run lint" }; };
const unit = dir => async () => { const r = await run("npm", ["test"], dir); return { ok: r.ok, note: `${last(r.out, /ℹ pass (\d+)/g) || 0} passed, ${last(r.out, /ℹ fail (\d+)/g) || 0} failed, ${last(r.out, /ℹ skipped (\d+)/g) || 0} skipped` }; };

// The linters, the client tests and the agents tests do not depend on one another, so they run at the same time. The agents' test files run four at a time, each in its own process.
const files = readdirSync(join(root, "agents/tests")).filter(f => /^test_.*\.py$/.test(f));
const parts = [step("server lint", lint("server")), step("client lint", lint("client")), step("client tests", unit("client")),
  step("agents tests", async () => { const all = await some(files, 4, async f => ({ f, ...await run(".venv/bin/python", ["-m", "unittest", "discover", "-s", "tests", "-p", f], "agents") })), ran = all.map(r => Number(last(r.out, /Ran (\d+) tests?/g) || 0));
    return { ok: files.length > 0 && all.every(r => r.ok) && ran.every(n => n > 0), note: `${ran.reduce((a, b) => a + b, 0)} run${all.filter(r => !r.ok).map(r => `, failed: ${r.f} ${(r.out.match(/^(?:FAIL|ERROR): test\w+/gm) || ["no test named"]).join(", ")}`).join("")}` }; })];
await Promise.all(parts);
await step("server tests", unit("server"));   // by itself: beside the agents' tests the computer is overloaded, and tests that measure time fail
const journey = step("journey (stand-in agents)", async () => { const r = await run(process.execPath, ["scripts/stub_e2e.mjs"]); return { ok: r.ok, note: `${(r.out.match(/^PASS/gm) || []).length} steps passed, ${(r.out.match(/^FAIL/gm) || []).length} failed` }; });
const built = await step("client build", async () => ({ ok: (await run("npm", ["run", "build"], "client")).ok, note: "vite" })); await journey;
// Budgets are gzipped sizes, set a little above today's, so that growth is noticed.
await step("bundle budget", () => { const dir = join(root, "client/dist/assets"), size = re => readdirSync(dir).filter(f => re.test(f)).reduce((n, f) => n + gzipSync(readFileSync(join(dir, f))).length, 0) / 1024;
  const parts = [["first script", size(/^index-.*\.js$/), 125], ["style sheet", size(/^index-.*\.css$/), 24], ["formatted text", size(/^rich-view-.*\.js$/), 140], ["landing motion", size(/^landing-motion-.*\.js$/), 100], ["ask your notes", size(/^Ask-.*\.js$/), 4], ["public pages", size(/^(?:Public|Accept)-.*\.js$/), 12]];
  return { ok: built && parts.every(([, now, max]) => now > 0 && now <= max), note: parts.map(([n, now, max]) => `${n} ${now.toFixed(0)}/${max} kB`).join(", ") }; });
const python = "tests/browser/.venv/bin/python";
if (!existsSync(join(root, python))) rows.push({ name: "accessibility", ok: false, note: "not run: tests/browser/.venv is missing" });
else {
  const port = 4300 + (process.pid % 200), preview = spawn("npx", ["vite", "preview", "--port", String(port), "--strictPort"], { cwd: join(root, "client"), stdio: "ignore", detached: true });
  await new Promise(r => setTimeout(r, 4000));
  await step("accessibility (axe, 2 themes)", async () => { const both = await Promise.all(["off", "on"].flatMap(theme => ["1/2", "2/2"].map(share => run(python, ["tests/browser/a11y.py", theme, share], ".", { BASE: `http://localhost:${port}/` })))), out = both.map(r => r.out).join("\n"), due = both.map(r => Number(last(r.out, /^screens to check: (\d+)/gm)));
    return { ok: both.every(r => r.ok) && due.every(n => n > 0), note: `${(out.match(/serious or critical: none/g) || []).length} of ${due.reduce((a, b) => a + b, 0) || "unknown"} screens without serious or critical findings` }; });
  try { process.kill(-preview.pid); } catch { preview.kill(); }
}
const commit = (await run("git", ["rev-parse", "--short", "HEAD"])).out.trim(), dirty = (await run("git", ["status", "--porcelain", "--untracked-files=no"])).out.trim() ? " with uncommitted changes" : "";
const today = new Date().toISOString().slice(0, 10), passed = rows.filter(r => r.ok).length;
console.log(`\n${"check".padEnd(30)}result  detail`); for (const r of rows) console.log(`${r.name.padEnd(30)}${r.ok ? "pass  " : "FAIL  "}  ${r.note}`);
console.log(`${passed} of ${rows.length} passed at ${commit}${dirty}.`);
writeFileSync(join(root, "docs/TEST_REPORT.md"), `# Test report\n\nWritten by \`npm run verify\` on ${today} (UTC), at commit \`${commit}\`${dirty}. No model was called.\n\n| Check | Result | Detail |\n|---|---|---|\n` +
  rows.map(r => `| ${r.name} | ${r.ok ? "pass" : "FAIL"} | ${r.note} |`).join("\n") + `\n\n${passed} of ${rows.length} passed. What these checks do not cover is listed in \`docs/STATUS.md\`.\n`);
process.exit(passed === rows.length ? 0 : 1);
