// Sessions, the password and Google accounts, against the real routes and a temporary MongoDB. Google's check of its own token is a stand-in; google.test.mjs tests that check itself.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process"; import { mkdtemp, rm } from "node:fs/promises"; import { tmpdir } from "node:os"; import { join } from "node:path";

const skip = spawnSync("mongod", ["--version"]).status === 0 ? false : "mongod is not installed", PORT = 26800 + (process.pid % 90), SECRET = "test-secret-".repeat(4);
let app, mongoose, mongod, dir, base, google = null, n = 0;
before(async () => {
  if (skip) return;
  dir = await mkdtemp(join(tmpdir(), "ff-auth-")); mongod = spawn("mongod", ["--dbpath", dir, "--port", String(PORT), "--bind_ip", "127.0.0.1", "--quiet"], { stdio: "ignore" });
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: SECRET, GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com", SESSION_MAX_DAYS: "", TRUST_PROXY: "1", S3_BUCKET: "", UPLOAD_DIR: join(dir, "up"), AGENTS_URL: "http://127.0.0.1:9", PWNED_CHECK: "false", RATE_LIMIT_STORE: "" });
  const { OAuth2Client } = await import("google-auth-library"); OAuth2Client.prototype.verifyIdToken = async () => { if (!google) throw new Error("bad token"); return { getPayload: () => google }; };
  app = await import("../index.js"); mongoose = (await import("mongoose")).default;
  await mongoose.connect(`mongodb://127.0.0.1:${PORT}/auth`, { serverSelectionTimeoutMS: 20000 }); await Promise.all(Object.values(mongoose.models).map(m => m.init().catch(() => {})));
  await new Promise(r => app.server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${app.server.address().port}/api`;
});
after(async () => { if (skip) return; app.io.close(); await new Promise(r => app.server.close(r)); await mongoose.disconnect(); await new Promise(r => { mongod.once("exit", r); mongod.kill(); }); await rm(dir, { recursive: true, force: true }); });

const PASSWORD = "river-lantern-47", APP = { "x-requested-with": "focusflow" }, address = () => `10.1.${n >> 8}.${n & 255}`;
// Each call can come from an address of its own, so that one test's limits do not reach another.
const call = async (method, path, { json, jar, token, headers = {}, ip = "10.0.0.1" } = {}) => {
  const r = await fetch(base + path, { method, headers: { "x-forwarded-for": ip, ...(json && { "content-type": "application/json" }), ...(jar && { cookie: `ff_session=${jar}`, ...APP }), ...(token && { authorization: "Bearer " + token }), ...headers }, body: json && JSON.stringify(json) });
  const set = r.headers.get("set-cookie") || ""; return { s: r.status, d: await r.json().catch(() => null), set, jar: /ff_session=([^;]+)/.exec(set)?.[1], renewed: r.headers.get("x-token") }; };
const person = async (more = {}) => { const email = `qa-auth-${++n}@example.com`, u = await app.User.create({ email, ...more }); return { u, email, jar: app.issue({ cookie() {} }, u).token }; };
const signUp = async (headers = {}) => { const email = `qa-auth-${++n}@example.com`; return { email, r: await call("POST", "/auth/register", { json: { email, password: PASSWORD }, headers, ip: address() }) }; };

// ---- S-04: the token is in the HttpOnly cookie and not in an answer
test("no sign-in answer holds the session token unless the caller asks for it by header", { skip }, async () => {
  const hidden = (r, what) => { assert.equal(r.s, 200, what); assert.ok(r.jar, `${what} sets the cookie`); assert.deepEqual(Object.keys(r.d).filter(k => !["user", "planReset", "refile"].includes(k)), [], what); assert.ok(!JSON.stringify(r.d).includes(r.jar), what); };
  const { email, r } = await signUp(); hidden(r, "register"); hidden(await call("POST", "/auth/login", { json: { email, password: PASSWORD } }), "sign-in");
  google = { sub: "s04", email: "qa-auth-g@example.com", email_verified: true }; const viaGoogle = h => call("POST", "/auth/google", { json: { credential: "x" }, headers: h }); hidden(await viaGoogle(), "Google");
  const ask = { "x-want-token": "1" }, asked = [(await signUp(ask)).r, await call("POST", "/auth/login", { json: { email, password: PASSWORD }, headers: ask }), await viaGoogle(ask)];
  for (const x of asked) { assert.equal(x.d.token, x.jar); assert.equal((await call("GET", "/me", { token: x.d.token })).s, 200); }
});
test("a profile change never returns a token, even when asked", { skip }, async () => {
  const { jar } = await person();
  for (const who of [{ jar }, { token: jar }]) for (const headers of [{}, { "x-want-token": "1" }]) { const r = await call("PATCH", "/me", { ...who, headers, json: { language: "Hindi" } }); assert.equal(r.s, 200); assert.equal(r.d.user.language, "Hindi"); assert.equal("token" in r.d, false); assert.doesNotMatch(JSON.stringify(r.d), /eyJ/); }
});
