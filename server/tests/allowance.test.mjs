// The daily limits on model calls, against the real routes and a temporary MongoDB, because the counts must hold when requests arrive together. The agents service is a stand-in.
import test, { before, after, beforeEach } from "node:test"; import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process"; import { mkdtemp, rm } from "node:fs/promises"; import { tmpdir } from "node:os"; import { join } from "node:path";

const skip = spawnSync("mongod", ["--version"]).status === 0 ? false : "mongod is not installed", PORT = 26000 + (process.pid % 90), SERVICE_LIMIT = 5;
let app, mongoose, mongod, dir, base, real, sent = [], mode = "ok";
before(async () => {
  if (skip) return;
  dir = await mkdtemp(join(tmpdir(), "ff-allow-")); mongod = spawn("mongod", ["--dbpath", dir, "--port", String(PORT), "--bind_ip", "127.0.0.1", "--quiet"], { stdio: "ignore" });
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4), ALLOWANCE_SALT: "test-salt-0123456789", AGENTS_DAILY_CALLS: "1", AGENTS_DAILY_ATTEMPTS: "3", AI_DAILY_GLOBAL_LIMIT: String(SERVICE_LIMIT), S3_BUCKET: "", UPLOAD_DIR: join(dir, "up"), AGENTS_URL: "http://127.0.0.1:8001", PWNED_CHECK: "false", RATE_LIMIT_STORE: "" });
  app = await import("../index.js"); mongoose = (await import("mongoose")).default;
  await mongoose.connect(`mongodb://127.0.0.1:${PORT}/allow`, { serverSelectionTimeoutMS: 20000 }); await Promise.all(Object.values(mongoose.models).map(m => m.init().catch(() => {})));
  real = globalThis.fetch;
  globalThis.fetch = async (url, o) => { const u = new URL(url); if (u.port !== "8001") return real(url, o);
    if (u.pathname === "/health") return new Response(JSON.stringify({ ok: true, tagBatch: 80 }));
    const body = JSON.parse(o.body); if (!body.localOnly) sent.push(u.pathname); await new Promise(r => setTimeout(r, 60)); // long enough for every parallel request to have passed a check that only reads
    if (mode === "down") throw new TypeError("connection refused");
    return new Response(JSON.stringify(mode === "ok" ? { note: "n", tags: [], turns: [{ who: "Analyst", text: "Words." }] } : { detail: "It failed." }), { status: mode === "ok" ? 200 : 502, headers: { "x-agent-call": JSON.stringify({ calls: body.localOnly ? 0 : 1 }) } }); };
  await new Promise(r => app.server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${app.server.address().port}/api`;
});
after(async () => { if (skip) return; globalThis.fetch = real; app.io.close(); await new Promise(r => app.server.close(r)); await mongoose.disconnect(); await new Promise(r => { mongod.once("exit", r); mongod.kill(); }); await rm(dir, { recursive: true, force: true }); });
beforeEach(async () => { if (skip) return; sent = []; mode = "ok"; await mongoose.connection.collection("allowances").deleteMany({}); });

let n = 0; const PASSWORD = "a long enough phrase 7";
const call = async (method, path, { json, token } = {}) => { const r = await real(base + path, { method, headers: { "x-want-token": "1", ...(json && { "content-type": "application/json" }), ...(token && { authorization: "Bearer " + token }) }, body: json && JSON.stringify(json) }); return { s: r.status, d: await r.json().catch(() => null) }; };
const register = async (email = `qa-allow-${++n}@example.com`) => { const r = await call("POST", "/auth/register", { json: { email, password: PASSWORD, accept: true } }); assert.equal(r.s, 200, JSON.stringify(r.d)); const u = await app.User.findOne({ email: email.trim().toLowerCase() }).lean(); return { email, token: r.d.token, uid: String(u._id) }; };
const ask = (p, text) => app.agents("/answer", { text }, { uid: p.uid }).then(() => "ok", e => e);
const left = async p => (await call("GET", "/allowance", { token: p.token })).d.left;

// ---- (a) one call is reserved before it is sent
test("ten parallel requests with an allowance of one let exactly one through", { skip }, async () => {
  const p = await register(), out = await Promise.all(Array.from({ length: 10 }, (_, i) => ask(p, `question ${i}`)));
  assert.equal(out.filter(x => x === "ok").length, 1); assert.equal(sent.length, 1, "one call reached the agents");
  assert.ok(out.filter(x => x !== "ok").every(e => e.by === "ours" && e.resetAt > new Date())); assert.equal(await left(p), 0);
});
test("an upload's two calls are reserved together, so a day with one left does not start them", { skip }, async () => {
  const p = await register(), { reserve, settle } = await import("../core/allowance.js"), day = new Date(Date.now() + 36e5), limit = { used: 3, tried: 9 }, take = n => reserve(app.Allowance, "two-calls", limit, day, n);
  const first = await take(2); assert.equal(first.used, 2); assert.equal(await take(2), null, "one is left, two are needed"); assert.equal((await take(1)).used, 3);
  await settle(app.Allowance, first, -1, 0); assert.equal((await app.Allowance.findById("two-calls").lean()).used, 2); void p;
});
test("a call that fails gives its place back, and the cap on attempts still holds", { skip }, async () => {
  const p = await register(); mode = "fail"; assert.match((await ask(p, "one")).message, /It failed/); assert.equal(await left(p), 1);
  mode = "down"; await ask(p, "two"); assert.equal(await left(p), 1); mode = "ok"; assert.equal(await ask(p, "three"), "ok"); assert.equal(await left(p), 0);
  const q = await register(); mode = "fail"; for (const x of ["a", "b", "c"]) assert.match((await ask(q, x)).message, /It failed/);
  assert.equal((await ask(q, "d")).by, "ours", "three failed attempts are the most in a day");
});
test("the count starts again once its day is over, and only once", { skip }, async () => {
  const p = await register(); assert.equal(await ask(p, "today"), "ok"); assert.equal((await ask(p, "more")).by, "ours");
  await mongoose.connection.collection("allowances").updateMany({}, { $set: { resetAt: new Date(Date.now() - 1000) } }); assert.equal(await left(p), 1);
  assert.equal((await Promise.all(Array.from({ length: 6 }, (_, i) => ask(p, `next ${i}`)))).filter(x => x === "ok").length, 1);
});

// ---- (b) the count outlives the account
test("an account deleted and registered again has no fresh allowance, whatever its spelling or time zone", { skip }, async () => {
  const p = await register(); assert.equal(await ask(p, "first"), "ok"); assert.equal(await left(p), 0);
  assert.equal((await call("DELETE", "/me", { token: p.token, json: { password: PASSWORD } })).s, 200);
  const again = await register(p.email.toUpperCase()); assert.notEqual(again.uid, p.uid); assert.equal(await left(again), 0);
  assert.equal((await call("PATCH", "/me", { token: again.token, json: { timezone: "Pacific/Kiritimati" } })).s, 200); assert.equal((await ask(again, "second")).by, "ours"); assert.equal(sent.length, 1);
  assert.equal(await ask(await register(), "another person"), "ok");
});
test("the counter holds a salted hash and no address, lapses after 48 hours, and is not in the export", { skip }, async () => {
  const p = await register(); await ask(p, "x"); const all = mongoose.connection.collection("allowances"), rows = await all.find({}).toArray(), mine = rows.find(r => r._id !== "service"), { createHash } = await import("node:crypto");
  assert.match(mine._id, /^[0-9a-f]{64}$/); assert.notEqual(mine._id, createHash("sha256").update(p.email).digest("hex"), "the address alone does not give the key");
  assert.ok(!JSON.stringify(rows).includes(p.email) && !JSON.stringify(rows).includes(p.uid));
  assert.deepEqual((await all.indexes()).filter(i => i.expireAfterSeconds !== undefined).map(i => [i.key, i.expireAfterSeconds]), [[{ startedAt: 1 }, 48 * 3600]]); assert.ok(Math.abs(Date.now() - mine.startedAt) < 60e3);
  const out = JSON.stringify((await call("GET", "/me/export", { token: p.token })).d); assert.ok(out.includes(p.email)); assert.ok(!out.includes(mine._id) && !/allowance/i.test(out));
});

// ---- (c) the whole service
test("the service-wide ceiling holds across accounts that ask at once, and a refusal costs the person nothing", { skip }, async () => {
  const people = []; for (let i = 0; i < 9; i++) people.push(await register());
  const out = await Promise.all(people.map(p => ask(p, "same time"))), refused = people.filter((_, i) => out[i] !== "ok");
  assert.equal(out.filter(x => x === "ok").length, SERVICE_LIMIT); assert.equal(sent.length, SERVICE_LIMIT);
  assert.ok(out.filter(x => x !== "ok").every(e => e.by === "service" && e.resetAt > new Date())); assert.equal(await left(refused[0]), 1);
});
test("a route that needs the model answers 429 with a plain message once the ceiling is reached", { skip }, async () => {
  const p = await register(); await call("PATCH", "/me", { token: p.token, json: { exam: "GATE", examDate: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) } });
  const d = await app.Deck.create({ user: p.uid, title: "Old", status: "ready", cards: [{ topic: "T", q: "Q?", a: "A" }] }); assert.equal((await call("POST", "/plan/rebuild", { token: p.token, json: {} })).s, 200);
  await app.Attempt.insertMany([1, 2, 3].map(() => ({ user: p.uid, attempt: "a", topic: "T", kind: "mixed", right: false, certainty: 3 }))); // a weak topic, without which the agents are not asked
  await mongoose.connection.collection("allowances").insertOne({ _id: "service", used: SERVICE_LIMIT, tried: SERVICE_LIMIT, resetAt: new Date(Date.now() + 36e5), startedAt: new Date() });
  for (const path of ["/plan/explain", `/decks/${d._id}/refile`]) { const r = await call("POST", path, { token: p.token, json: {} }); assert.equal(r.s, 429, path); assert.match(r.d.error, /^FocusFlow has reached its limit of model calls for today\./); }
  assert.equal(sent.length, 0);
});
