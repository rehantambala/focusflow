import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const INDEX = fileURLToPath(new URL("../index.js", import.meta.url));
const GOOD = {
  TRUST_PROXY: "1",
  RATE_LIMIT_STORE: "mongo",
  AGENTS_TOKEN: "sentinel-agents-token-0123456789",
  JWT_SECRET: "sentinel-jwt-secret-0123456789-abcdefghij",
  ALLOWANCE_SALT: "sentinel-salt-0123456789",
  MONGO_URL: "mongodb://sentinel-user:sentinel-pass@sentinel-host.invalid:27017/sentinel",
};
const CASES = [
  ["TRUST_PROXY", { TRUST_PROXY: "sentinel-hops" }],
  ["TRUST_PROXY", { TRUST_PROXY: "0" }],
  ["TRUST_PROXY", { TRUST_PROXY: "" }],
  ["RATE_LIMIT_STORE", { RATE_LIMIT_STORE: "" }],
  ["AGENTS_TOKEN", { AGENTS_TOKEN: "" }],
  ["JWT_SECRET", { JWT_SECRET: "" }],
  ["ALLOWANCE_SALT", { ALLOWANCE_SALT: "" }],
  ["ALLOWANCE_SALT", { ALLOWANCE_SALT: "sentinel" }],
  ["MONGO_URL", { MONGO_URL: "mongodb://sentinel-host.invalid:27017/sentinel" }],
];

// An empty string, not a deleted variable: index.js loads ../.env, which fills only variables that are not defined.
for (const [name, override] of CASES) {
  test(`production start-up refuses when ${name} is missing`, () => {
    const env = { ...process.env, ...GOOD, ...override, NODE_ENV: "production", FOCUSFLOW_TEST: "" };
    const r = spawnSync(process.execPath, [INDEX], { env, encoding: "utf8", timeout: 20000 });
    const out = (r.stdout || "") + (r.stderr || "");
    assert.notEqual(r.status, 0, "exit code must be non-zero");
    assert.notEqual(r.status, null, "process must exit by itself");
    assert.ok(out.includes(name), `output must name ${name}: ${out}`);
    assert.ok(!out.includes("sentinel"), "output must contain no setting value");
  });
}

// The same start-up against a temporary mongod that has a user, which is what production needs. A valid configuration starts; a duplicate result stops it at the unique index.
import { spawn } from "node:child_process"; import { mkdtemp, rm } from "node:fs/promises"; import { networkInterfaces, tmpdir } from "node:os"; import { join } from "node:path"; import mongoose from "mongoose";
const MONGOD = spawnSync("mongod", ["--version"]).status === 0, DB = 28000 + (process.pid % 400), API = 28500 + (process.pid % 400);
// Which address the API listens on. The database address leads nowhere: the API listens first and then keeps trying to connect.
test("the API listens on this machine only, unless HOST says otherwise, and prints the address", { timeout: 40000 }, async () => {
  for (const [i, [HOST, want]] of [["", "127.0.0.1"], ["0.0.0.0", "0.0.0.0"]].entries()) {
    const port = API + 500 + i, p = spawn(process.execPath, [INDEX], { env: { ...process.env, HOST, PORT: String(port), NODE_ENV: "development", FOCUSFLOW_TEST: "", SERVE_CLIENT: "", MONGO_URL: "mongodb://127.0.0.1:9/none" } }); let out = ""; p.stdout.on("data", d => { out += d; }); p.stderr.on("data", d => { out += d; });
    try {
      for (let n = 0; n < 100 && !out.includes("API on"); n++) await new Promise(r => setTimeout(r, 100)); assert.ok(out.includes(`API on ${want}:${port}`), out);
      const away = Object.values(networkInterfaces()).flat().find(x => x.family === "IPv4" && !x.internal)?.address, answers = host => fetch(`http://${host}:${port}/api/health`, { signal: AbortSignal.timeout(3000) }).then(() => true, () => false);
      assert.equal(await answers("127.0.0.1"), true); if (away) assert.equal(await answers(away), want === "0.0.0.0", "from the address other machines use");
    } finally { p.kill(); }
  }
});
test("production starts with a valid configuration, and stops when the unique index on results cannot be built", { skip: !MONGOD && "mongod is not installed", timeout: 90000 }, async () => {
  let c; const dir = await mkdtemp(join(tmpdir(), "ff-start-")), kids = [], url = `mongodb://qa:qa-pass-1@127.0.0.1:${DB}/startup?authSource=admin`, admin = `mongodb://127.0.0.1:${DB}/admin`;
  const api = (db = "startup") => { const p = spawn(process.execPath, [INDEX], { env: { ...process.env, ...GOOD, MONGO_URL: url.replace("/startup?", `/${db}?`), NODE_ENV: "production", FOCUSFLOW_TEST: "", PORT: String(API), UPLOAD_DIR: join(dir, "up"), PWNED_CHECK: "false" } }); let out = ""; p.stdout.on("data", d => { out += d; }); p.stderr.on("data", d => { out += d; }); kids.push(p); return { p, out: () => out, done: new Promise(r => p.on("exit", r)) }; };
  try {
    kids.push(spawn("mongod", ["--dbpath", dir, "--port", String(DB), "--bind_ip", "127.0.0.1", "--quiet"], { stdio: "ignore" }));
    c = await (async () => { for (let i = 0; i < 80; i++) { try { return await mongoose.createConnection(admin, { serverSelectionTimeoutMS: 500 }).asPromise(); } catch { await new Promise(r => setTimeout(r, 250)); } } throw new Error("mongod did not start"); })();
    await c.db.command({ createUser: "qa", pwd: "qa-pass-1", roles: [{ role: "root", db: "admin" }] });
    const a = api(); let healthy = false; for (let i = 0; i < 60 && !healthy; i++) { healthy = await fetch(`http://127.0.0.1:${API}/api/health`).then(r => r.json()).then(h => h.ok === true, () => false); if (!healthy) await new Promise(r => setTimeout(r, 250)); }
    assert.ok(healthy, "a valid production configuration starts and reaches the database: " + a.out()); assert.ok(!a.out().includes("Production start-up refused")); a.p.kill(); await a.done;
    const dup = { user: new mongoose.Types.ObjectId(), attempt: "same", topic: "T", correct: 1, total: 1 };     await c.useDb("startup2").collection("results").insertMany([{ ...dup }, { ...dup }]); // a second database, so that no index exists yet and the duplicates can be stored
    const b = api("startup2"), code = await Promise.race([b.done, new Promise(r => setTimeout(() => r("still running"), 20000))]);
    assert.equal(code, 1, b.out()); assert.match(b.out(), /Production start-up refused: the unique index on results/); assert.ok(!b.out().includes("qa-pass-1") && !b.out().includes("same"), "no value is printed");
  } finally { await c?.close().catch(() => {}); kids.forEach(p => p.kill()); await new Promise(r => setTimeout(r, 500)); await rm(dir, { recursive: true, force: true }); }
});
