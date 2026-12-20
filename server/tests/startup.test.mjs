import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const INDEX = fileURLToPath(new URL("../index.js", import.meta.url));
const GOOD = {
  RATE_LIMIT_STORE: "mongo",
  AGENTS_TOKEN: "sentinel-agents-token-0123456789",
  JWT_SECRET: "sentinel-jwt-secret-0123456789-abcdefghij",
  MONGO_URL: "mongodb://sentinel-user:sentinel-pass@sentinel-host.invalid:27017/sentinel",
};
const CASES = [
  ["RATE_LIMIT_STORE", { RATE_LIMIT_STORE: "" }],
  ["AGENTS_TOKEN", { AGENTS_TOKEN: "" }],
  ["JWT_SECRET", { JWT_SECRET: "" }],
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
