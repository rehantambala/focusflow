// Sessions, the password and Google accounts, against the real routes and a temporary MongoDB. Google's check of its own token is a stand-in; google.test.mjs tests that check itself.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import jwt from "jsonwebtoken"; import { io as connect } from "socket.io-client";
import { execFile, spawn, spawnSync } from "node:child_process"; import { promisify } from "node:util"; import { mkdtemp, rm } from "node:fs/promises"; import { tmpdir } from "node:os"; import { join } from "node:path";

const skip = spawnSync("mongod", ["--version"]).status === 0 ? false : "mongod is not installed", PORT = 26100 + (process.pid % 90), SECRET = "test-secret-".repeat(4);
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
const signUp = async (headers = {}) => { const email = `qa-auth-${++n}@example.com`; return { email, r: await call("POST", "/auth/register", { json: { email, password: PASSWORD, accept: true }, headers, ip: address() }) }; };

// ---- S-04: the token is in the HttpOnly cookie and not in an answer
test("no sign-in answer holds the session token unless the caller asks for it by header", { skip }, async () => {
  const hidden = (r, what) => { assert.equal(r.s, 200, what); assert.ok(r.jar, `${what} sets the cookie`); assert.deepEqual(Object.keys(r.d).filter(k => !["user", "planReset", "refile"].includes(k)), [], what); assert.ok(!JSON.stringify(r.d).includes(r.jar), what); };
  const { email, r } = await signUp(); hidden(r, "register"); hidden(await call("POST", "/auth/login", { json: { email, password: PASSWORD } }), "sign-in");
  google = { sub: "s04", email: "qa-auth-g@example.com", email_verified: true }; const viaGoogle = h => call("POST", "/auth/google", { json: { credential: "x", accept: true }, headers: h }); hidden(await viaGoogle(), "Google");
  const ask = { "x-want-token": "1" }, asked = [(await signUp(ask)).r, await call("POST", "/auth/login", { json: { email, password: PASSWORD }, headers: ask }), await viaGoogle(ask)];
  for (const x of asked) { assert.equal(x.d.token, x.jar); assert.equal((await call("GET", "/me", { token: x.d.token })).s, 200); }
});
test("a profile change never returns a token, even when asked", { skip }, async () => {
  const { jar } = await person();
  for (const who of [{ jar }, { token: jar }]) for (const headers of [{}, { "x-want-token": "1" }]) { const r = await call("PATCH", "/me", { ...who, headers, json: { language: "Hindi" } }); assert.equal(r.s, 200); assert.equal(r.d.user.language, "Hindi"); assert.equal("token" in r.d, false); assert.doesNotMatch(JSON.stringify(r.d), /eyJ/); }
});

// ---- S-05: a session ends, however often it is used
const DAY = 86400, now = () => Math.floor(Date.now() / 1000), hand = (u, claims) => jwt.sign({ uid: u.id, v: u.tokenVersion || 0, ...claims }, SECRET, { algorithm: "HS256", expiresIn: 7 * DAY });
const socket = token => new Promise(res => { const s = connect(base.slice(0, -4), { auth: { token }, transports: ["websocket"], reconnection: false, forceNew: true }); s.on("connect", () => { s.close(); res("connected"); }); s.on("connect_error", e => { s.close(); res(e.message); }); });
test("a session that began more than 30 days ago is refused and its cookie cleared, though its token is in date", { skip }, async () => {
  const { u } = await person();
  for (const [name, claims] of [["31 days", { st: now() - 31 * DAY }], ["1970", { st: 1, iat: now() - 2 * DAY }]]) {
    const old = hand(u, claims), r = await call("GET", "/me", { jar: old }); assert.equal(r.s, 401, name); assert.match(r.set, /ff_session=;/, "the cookie is cleared"); assert.equal(r.d.error, "Sign in to continue.");
    const b = await call("GET", "/me", { token: old }); assert.equal(b.s, 401); assert.equal(b.renewed, null); assert.equal(await socket(old), "auth", "a socket is refused as well");
  }
  const young = hand(u, { st: now() - 29 * DAY }); assert.equal((await call("GET", "/me", { jar: young })).s, 200); assert.equal(await socket(young), "connected");
});
test("a renewal and a profile change keep the start of the session, so neither extends its life", { skip }, async () => {
  const { u } = await person(), st = now() - 29 * DAY, r = await call("GET", "/me", { jar: hand(u, { st, iat: now() - 2 * DAY }) });
  assert.equal(r.s, 200); const next = jwt.decode(r.jar); assert.equal(next.st, st); assert.ok(next.iat >= now() - 60);
  assert.equal(jwt.decode((await call("PATCH", "/me", { jar: r.jar, json: { language: "Telugu" } })).jar).st, st);
  assert.equal((await call("GET", "/me", { jar: hand(u, { iat: next.iat, st: st - 2 * DAY }) })).s, 401);
});
test("a socket is closed when its session reaches the limit, before its token expires", { skip }, async () => {
  const { u } = await person(), s = connect(base.slice(0, -4), { auth: { token: hand(u, { st: now() - 30 * DAY + 3 }) }, transports: ["websocket"], reconnection: false, forceNew: true });
  const closed = new Promise(r => s.on("disconnect", r)); await new Promise((res, rej) => { s.on("connect", res); s.on("connect_error", rej); });
  assert.equal(await Promise.race([closed, new Promise(r => setTimeout(() => r("still open"), 6000))]), "io server disconnect"); s.close();
});
test("SESSION_MAX_DAYS sets the limit, and an empty or unreadable value means 30", async () => {
  // Not spawnSync: while that blocks this process for some seconds, the server's idle connections pass their time limit and the next request is reset.
  const run = async v => (await promisify(execFile)(process.execPath, ["--input-type=module", "-e", 'const { SESSION_MAX } = await import("./index.js"); console.log("max=" + SESSION_MAX); process.exit(0)'], { cwd: new URL("..", import.meta.url), env: { PATH: process.env.PATH, FOCUSFLOW_TEST: "1", JWT_SECRET: SECRET, SESSION_MAX_DAYS: v }, encoding: "utf8", timeout: 60000 })).stdout.match(/max=(.*)/)?.[1];
  assert.deepEqual(await Promise.all(["7", "", "soon"].map(run)), [7, 30, 30].map(d => String(d * DAY)));
});

// ---- S-06: changing the password
const NEXT = "copper-meadow-82", change = (who, current, next, ip = address()) => call("POST", "/auth/password", { ...who, ip, json: { current, password: next } });
const login = (email, password) => call("POST", "/auth/login", { json: { email, password }, ip: address() }).then(r => r.s);
const withPassword = async () => { const { email, r } = await signUp(); return { email, jar: r.jar, u: await app.User.findOne({ email }).lean() }; };
test("a password change needs a session, the app's header, the current password and a good new one", { skip }, async () => {
  const p = await withPassword(), same = async why => { const u = await app.User.findOne({ email: p.email }).lean(); assert.deepEqual([u.hash, u.tokenVersion], [p.u.hash, 0], why); };
  assert.equal((await change({}, PASSWORD, NEXT)).s, 401); assert.equal((await change({ jar: p.jar, headers: { "x-requested-with": "" } }, PASSWORD, NEXT)).s, 403); await same("no session, or no header");
  for (const wrong of ["wrong-wrong-wrong", "", undefined, { $ne: 1 }, PASSWORD + "x".repeat(300)]) { const r = await change({ jar: p.jar }, wrong, NEXT); assert.equal(r.s, 403, String(wrong)); assert.equal(r.d.code, "password"); assert.equal(r.jar, undefined); }
  await same("a wrong current password");
  const q = await withPassword(); for (const weak of ["short", "password123", q.email, "x".repeat(80), undefined, { $ne: 1 }]) { const r = await change({ jar: q.jar }, PASSWORD, weak); assert.equal(r.s, 400, String(weak)); assert.ok(r.d.error); }
  assert.equal(await login(q.email, PASSWORD), 200, "the old password still works");
});
test("a password change signs out every other session and keeps this one", { skip }, async () => {
  const p = await withPassword(), other = (await call("POST", "/auth/login", { json: { email: p.email, password: PASSWORD }, ip: address() })).jar;
  const s = connect(base.slice(0, -4), { auth: { token: other }, transports: ["websocket"], reconnection: false, forceNew: true }), closed = new Promise(r => s.on("disconnect", r)); await new Promise((res, rej) => { s.on("connect", res); s.on("connect_error", rej); });
  const r = await change({ jar: p.jar }, PASSWORD, NEXT); assert.equal(r.s, 200, JSON.stringify(r.d)); assert.ok(r.jar); assert.equal(r.d.token, undefined); assert.doesNotMatch(JSON.stringify(r.d), /\$2[aby]\$/);
  assert.equal(jwt.decode(r.jar).st, jwt.decode(p.jar).st, "the session keeps its start");
  assert.equal((await call("GET", "/me", { jar: r.jar })).s, 200, "this session goes on"); for (const old of [other, p.jar]) assert.equal((await call("GET", "/me", { jar: old })).s, 401, "an old session is dead");
  assert.equal(await Promise.race([closed, new Promise(x => setTimeout(() => x("still open"), 3000))]), "io server disconnect");
  assert.equal(await login(p.email, PASSWORD), 401); assert.equal(await login(p.email, NEXT), 200); assert.equal((await app.User.findById(p.u._id).lean()).tokenVersion, 1);
});
test("two changes at once: one wins, and the other is refused", { skip }, async () => {
  const p = await withPassword(), out = await Promise.all([change({ jar: p.jar }, PASSWORD, NEXT), change({ jar: p.jar }, PASSWORD, NEXT + "9")]);
  assert.equal(out.filter(r => r.s === 200).length, 1); assert.ok(out.every(r => [200, 401, 403].includes(r.s))); assert.equal((await app.User.findById(p.u._id).lean()).tokenVersion, 1);
});
test("an account that signs in with Google only is told it has no password to change", { skip }, async () => {
  const p = await person({ emailVerified: true }), r = await change({ jar: p.jar }, "", NEXT); assert.equal(r.s, 409); assert.match(r.d.error, /signs in with Google/); assert.equal((await app.User.findById(p.u._id).lean()).hash, undefined);
});
test("password changes are limited for each account, wherever they come from, and for each address", { skip }, async () => {
  const p = await withPassword(), codes = []; for (let i = 0; i < 9; i++) codes.push((await change({ jar: p.jar }, "wrong-" + i, NEXT, `10.7.0.${i}`)).s); assert.deepEqual(codes, [...Array(8).fill(403), 429]);
  const q = await withPassword(); assert.equal((await change({ jar: q.jar }, "wrong", NEXT, "10.7.0.0")).s, 403, "another account is not held back");
  const many = []; for (let i = 0; i < 5; i++) many.push(...await Promise.all(Array.from({ length: 20 }, () => change({}, "x", NEXT, "10.8.0.1")))); assert.ok(many.every(r => r.s === 401));
  assert.equal((await change({ jar: q.jar }, PASSWORD, NEXT, "10.8.0.1")).s, 429); assert.equal((await change({ jar: q.jar }, PASSWORD, NEXT, "10.8.0.2")).s, 200, "another address is not held back");
});

// ---- S-14: a Google account is known by Google's fixed id, not by its address
const byGoogle = (sub, email, more = {}) => { google = { sub, email, email_verified: true, name: "QA Google", ...more }; return call("POST", "/auth/google", { json: { credential: "x", accept: true }, ip: address() }); };
const REFUSED = "Google sign-in could not be verified.", fresh = () => `qa-auth-${++n}@example.com`;
test("the first Google sign-in stores the id, and later ones find the account by it, even after its address has changed", { skip }, async () => {
  const email = fresh(), a = await byGoogle("sub-1", email); assert.equal(a.s, 200); const u = await app.User.findOne({ email }).lean(); assert.equal(u.googleId, "sub-1"); assert.equal(u.emailVerified, true);
  const b = await byGoogle("sub-1", fresh()); assert.equal(b.s, 200); assert.equal(b.d.user.email, email, "the same account"); assert.equal(await app.User.countDocuments({ googleId: "sub-1" }), 1);
  assert.ok(!JSON.stringify([a.d, b.d, (await call("GET", "/me/export", { jar: a.jar })).d]).includes("sub-1"), "the id is not sent out");
});
test("an address that has passed to another Google account does not open the old one", { skip }, async () => {
  const email = fresh(); await byGoogle("sub-2", email); const r = await byGoogle("sub-3", email); assert.equal(r.s, 401); assert.equal(r.d.error, REFUSED); assert.equal(r.jar, undefined);
  assert.equal((await app.User.findOne({ email }).lean()).googleId, "sub-2"); assert.equal(await app.User.countDocuments({ googleId: "sub-3" }), 0);
});
test("an account from before the id was kept is linked only if its address was verified", { skip }, async () => {
  const old = await person({ emailVerified: true }), r = await byGoogle("sub-4", old.email); assert.equal(r.s, 200); assert.equal((await app.User.findById(old.u._id).lean()).googleId, "sub-4"); assert.equal((await byGoogle("sub-5", old.email)).s, 401);
  const p = await withPassword(), no = await byGoogle("sub-6", p.email); assert.equal(no.s, 401); assert.match(no.d.error, /already has an account with a password/); assert.equal(no.jar, undefined);
  const after = await app.User.findById(p.u._id).lean(); assert.deepEqual([after.hash, after.tokenVersion, after.emailVerified, after.googleId], [p.u.hash, 0, false, undefined], "nothing about it has changed"); assert.equal((await call("GET", "/me", { jar: p.jar })).s, 200);
});
test("a Google token without a usable id is refused", { skip }, async () => {
  for (const sub of [undefined, "", 7, { $ne: 1 }, "x".repeat(256)]) { const email = fresh(); assert.equal((await byGoogle(sub, email)).s, 401, String(sub)); assert.equal(await app.User.countDocuments({ email }), 0); }
});
test("sign-ins at the same moment make one account, and link an older one to one id only", { skip }, async () => {
  const email = fresh(); google = { sub: "sub-7", email, email_verified: true }; const go = () => call("POST", "/auth/google", { json: { credential: "x", accept: true }, ip: address() });
  assert.deepEqual((await Promise.all([go(), go(), go()])).map(r => r.s), [200, 200, 200]); assert.equal(await app.User.countDocuments({ email }), 1);
  const old = await person({ emailVerified: true }); let k = 0;
  const { OAuth2Client } = await import("google-auth-library"), was = OAuth2Client.prototype.verifyIdToken; OAuth2Client.prototype.verifyIdToken = async () => { const p = { sub: `race-${++k}`, email: old.email, email_verified: true }; return { getPayload: () => p }; };
  try { assert.deepEqual((await Promise.all([go(), go(), go()])).map(r => r.s).sort(), [200, 401, 401]); } finally { OAuth2Client.prototype.verifyIdToken = was; }
});
test("the id is unique in the database, and accounts without one do not clash", { skip }, async () => {
  const at = (await app.User.collection.indexes()).find(i => i.key.googleId); assert.deepEqual([at?.unique, at?.sparse], [true, true]); await person(); await person();
  await person({ googleId: "sub-8" }); await assert.rejects(person({ googleId: "sub-8" }), e => e.code === 11000);
});
