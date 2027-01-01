// The server's routes, run in production mode against stand-in models, so no database is needed. These tests show what the server accepts and refuses and what it
// asks the database to do. They do not show that MongoDB behaves as the stand-ins do: scripts/e2e_live.mjs does that, run through scripts/stub_e2e.mjs against a real mongod.
process.env.FOCUSFLOW_TEST = "1"; process.env.SOCKETS_PER_ADDRESS = "100"; /* one test fills a room from this machine */ process.env.GROUP_CHARS = "120000"; /* the group size these figures were worked out with */ process.env.NODE_ENV = "production"; process.env.JWT_SECRET = "test-secret-".repeat(4); process.env.AGENTS_TOKEN = "test-agents-token-12345"; process.env.AGENTS_URL = "http://127.0.0.1:9"; // port 9 (discard) never answers, so a real agents service on this machine cannot change the result
process.env.OPEN_EXAMS = "University semester,GATE,JEE,NEET,Other"; /* every exam is open here; signup.test.mjs covers the setting */ process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com"; delete process.env.CORS_ORIGIN; delete process.env.S3_BUCKET; delete process.env.PWNED_CHECK;
process.env.UPLOAD_DIR = new URL("../.test-uploads", import.meta.url).pathname;
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import jwt from "jsonwebtoken"; import mongoose from "mongoose"; import { existsSync } from "node:fs";
import { OAuth2Client } from "google-auth-library"; import { io as connect } from "socket.io-client"; import fs from "node:fs/promises";

import { standInAnswers, standInCounters } from "./counters.mjs";
let googleReply = null; OAuth2Client.prototype.verifyIdToken = async () => { if (!googleReply) throw new Error("bad token"); return { getPayload: () => googleReply }; };
const { removeUnderPrefix, storage, server, io, User, Deck, Result, Attempt, Score, AgentCall, Allowance, keyOfPerson, Material, ChunkNote, housekeeping } = await import("../index.js"); const counters = standInCounters(Allowance);
const COOKIE = "ff_session";
// The agents service's limit on the cards of one /tag call, which the API asks of its /health.
const netFetch = globalThis.fetch;
globalThis.fetch = (url, o) => (String(url) === process.env.AGENTS_URL + "/health" ? Promise.resolve(new Response(JSON.stringify({ ok: true, tagBatch: 80 }))) : netFetch(url, o));
Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
const SECRET = process.env.JWT_SECRET, hex = () => new mongoose.Types.ObjectId().toHexString();

// ---- Stand-in models: a query that can be awaited and chained, and a few documents held in memory.
const q = v => { const o = { select: s => (rec("select", s), o), lean: () => o, sort: () => o, cursor: () => ({ async *[Symbol.asyncIterator]() { for (const x of [].concat(v ?? [])) yield x; } }), then: (a, b) => Promise.resolve(v).then(a, b) }; return o; };
const users = new Map(), calls = [];
const rec = (name, ...args) => calls.push({ name, args });
const seen = name => calls.filter(c => c.name === name);
const makeUser = (o = {}) => { const id = hex(); const u = { _id: id, id, email: `u${id.slice(-6)}@example.com`, tokenVersion: 0, emailVerified: false, language: "English", save: async () => {}, ...o }; users.set(id, u); return u; };
User.findById = id => (rec("User.findById", id), q(users.get(String(id)) ?? null));
User.findOne = f => { rec("User.findOne", f); return q([...users.values()].find(u => ["email", "googleId"].some(k => typeof f[k] === "string" && u[k] === f[k])) ?? null); };
User.create = async d => { rec("User.create", d); if ([...users.values()].some(u => u.email === d.email)) throw Object.assign(new Error("dup"), { code: 11000 }); return makeUser(d); };
User.findByIdAndUpdate = (id, upd, opts) => { rec("User.findByIdAndUpdate", id, upd, opts); const u = users.get(String(id)); if (u && upd.$inc?.tokenVersion) u.tokenVersion += upd.$inc.tokenVersion; if (u && !upd.$inc && !upd.$push) Object.assign(u, upd); return q(u ?? null); };
User.findByIdAndDelete = id => { rec("User.findByIdAndDelete", id); users.delete(String(id)); return q(null); };
User.updateOne = async (...a) => rec("User.updateOne", ...a);
let decks = []; Deck.find = f => (rec("Deck.find", f), q(decks.filter(d => String(d.user) === String(f.user) && (!f.status || d.status === f.status))));
Deck.countDocuments = async f => (rec("Deck.countDocuments", f), decks.filter(d => String(d.user) === String(f.user)).length);
Deck.create = async d => { rec("Deck.create", d); const x = { _id: new mongoose.Types.ObjectId(), ...d, save: async () => {} }; x.id = String(x._id); decks.push(x); return x; };
Deck.deleteMany = async f => { rec("Deck.deleteMany", f); decks = decks.filter(d => String(d.user) !== String(f.user)); };
Deck.findOneAndDelete = f => { rec("Deck.findOneAndDelete", f); return q(null); };
Deck.findOne = f => { rec("Deck.findOne", f); return q(null); };
Deck.updateOne = async (...a) => rec("Deck.updateOne", ...a);
Result.deleteMany = async f => rec("Result.deleteMany", f); Attempt.deleteMany = async f => rec("Attempt.deleteMany", f);
let storedAttempts = new Set(), slow = 0, insertFails = null;
Result.exists = async f => { rec("Result.exists", f); if (slow) await new Promise(r => setTimeout(r, slow)); return storedAttempts.has(f.attempt) ? { _id: 1 } : null; };
Result.insertMany = async l => { rec("Result.insertMany", l); if (insertFails) throw insertFails; l.forEach(x => storedAttempts.add(x.attempt)); }; Attempt.insertMany = async l => rec("Attempt.insertMany", l);
Result.createIndexes = async () => rec("Result.createIndexes"); let planned = new Set(); Score.updateOne = async (...a) => { rec("Score.updateOne", ...a); if (a[1]?.$set?.planned) planned.add(a[0].attempt); }; Score.exists = async f => (planned.has(f.attempt) ? { _id: 1 } : null);
Attempt.find = () => q([]); standInAnswers(Attempt, Result);
const { Report, Mistake, Study, Paper, CardCheck } = await import("../index.js"); CardCheck.findOne = () => q(null); CardCheck.exists = async () => null; CardCheck.distinct = async () => []; CardCheck.find = () => q([]); CardCheck.deleteMany = async f => rec("CardCheck.deleteMany", f); Paper.findOne = () => q(null); Paper.exists = async () => null; Paper.distinct = async () => []; Paper.updateMany = async () => ({}); Paper.deleteMany = async f => rec("Paper.deleteMany", f); Paper.find = () => q([]); Study.updateOne = async () => ({}); Study.countDocuments = Mistake.countDocuments = async () => 0; Study.find = () => q([]); Study.deleteMany = async f => rec("Study.deleteMany", f); Mistake.find = () => q([]); Mistake.deleteMany = async f => rec("Mistake.deleteMany", f);
for (const M of [Material, ChunkNote, Report]) { M.updateOne = async () => ({}); M.deleteMany = async () => ({}); M.find = () => ({ lean: async () => [] }); M.findOne = () => ({ lean: async () => null }); }
Result.find = () => q([]); Score.find = () => q([]); Result.updateOne = async () => ({}); AgentCall.create = async d => rec("AgentCall.create", d); AgentCall.findOne = () => ({ sort: () => ({ lean: async () => null }) }); AgentCall.find = () => ({ select: () => ({ lean: async () => [] }) }); AgentCall.updateMany = async () => ({}); AgentCall.deleteMany = async f => rec("AgentCall.deleteMany", f); Score.deleteMany = async f => rec("Score.deleteMany", f);
for (const M of [Attempt, Study]) M.exists = async () => null; for (const M of [Attempt, Result, Score, Study]) M.distinct = async () => []; // no session was begun today
const reset = () => { planned = new Set(); calls.length = 0; googleReply = null; storedAttempts = new Set(); slow = 0; insertFails = null; };

let base;
before(async () => { await new Promise(r => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(async () => { io.close(); await new Promise(r => server.close(r)); await fs.rm(process.env.UPLOAD_DIR, { recursive: true, force: true }); });

const call = async (method, path, { json, token, headers = {}, body } = {}) => {
  const r = await fetch(base + path, { method, headers: { ...(json !== undefined && { "content-type": "application/json" }), ...(token && { authorization: "Bearer " + token }), ...headers }, body: json !== undefined ? JSON.stringify(json) : body });
  return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) };
};
const sign = (u, extra = {}, secret = SECRET, opts = { expiresIn: "7d" }) => jwt.sign({ uid: u.id, v: u.tokenVersion || 0, ...extra }, secret, { algorithm: "HS256", ...opts });
const sessionFor = (o = {}) => { const u = makeUser(o); return { u, t: sign(u) }; };
const roomFor = async (t, code) => (await call("POST", code ? "/api/rooms/join" : "/api/rooms", { json: { code }, token: t })).body; // { code, ticket } for a new room, or a ticket for a code
const withCookie = (t, h = {}) => ({ cookie: `${COOKIE}=${t}`, ...h });
const APP = { "x-requested-with": "focusflow" };

test("queries treat request values as data and drop unknown fields", () => {
  const cast = f => { const x = User.find(f); x._castConditions(); return { c: x._conditions, err: x.error() }; };
  const a = cast({ email: { $ne: null } }); assert.deepEqual(a.c, { email: { $eq: { $ne: null } } }); assert.ok(a.err, "an object cannot be cast to an email address");
  const b = cast({ email: "a@example.com", hash: { $exists: true }, notAField: 1 }); assert.ok(!("notAField" in b.c)); assert.deepEqual(b.c.hash, { $eq: { $exists: true } });
  assert.equal(mongoose.get("sanitizeFilter"), true); assert.equal(mongoose.get("strictQuery"), true);
});

test("health tells the public only whether the server is up", async () => {
  const r = await call("GET", "/api/health"); assert.equal(r.status, 200); assert.deepEqual(r.body, { ok: true });
  const d = await call("GET", "/api/health", { headers: { "x-agents-token": "wrong" } }); assert.deepEqual(d.body, { ok: true });
  const p = await call("GET", "/api/health", { headers: { "x-agents-token": process.env.AGENTS_TOKEN } });
  assert.equal(p.status, 200); for (const k of ["database", "agents", "storage"]) assert.ok(k in p.body, k);
});

test("a request from another site is refused, even one that only reads and carries the cookie", async () => {
  const { t } = sessionFor(), from = (origin, method = "GET", path = "/api/me") => call(method, path, { headers: withCookie(t, { ...APP, ...(origin && { origin }) }), ...(method !== "GET" && { json: {} }) });
  for (const origin of ["https://evil.example", "null", "not an address"]) for (const [m, p] of [["GET", "/api/me"], ["GET", "/api/decks"], ["PATCH", "/api/me"], ["POST", "/api/auth/login"]]) { const r = await from(origin, m, p); assert.equal(r.status, 403, `${origin} ${m} ${p}`); assert.deepEqual(Object.keys(r.body), ["error"]); }
  assert.equal((await from(base)).status, 200); assert.equal((await from()).status, 200, "a browser sends no origin with a plain read on the same site");
});
test("a failure inside a route tells the browser nothing of its cause", async () => {
  const { t } = sessionFor(), kept = [User.findById, Deck.find, Attempt.aggregate], said = [], log = console.error; console.error = (...a) => said.push(a.join(" "));
  const fail = () => { throw Object.assign(new Error("connect ECONNREFUSED mongodb://u:pw@10.0.0.5:27017/ff at /srv/focusflow/server/index.js:12:3"), { name: "MongoServerError", code: 11600 }); };
  try {
    Attempt.aggregate = fail; const a = await call("GET", "/api/calibration", { token: t }); Deck.find = fail; const b = await call("GET", "/api/decks", { token: t }); User.findById = fail; const c = await call("GET", "/api/me", { token: t });
    for (const r of [a, b, c]) { assert.equal(r.status, 500); assert.deepEqual(r.body, { error: "Something went wrong on the server. Try again." }); }
  } finally { [User.findById, Deck.find, Attempt.aggregate] = kept; console.error = log; }
  assert.ok(said.length >= 3); assert.doesNotMatch(said.join("\n"), /pw@|10\.0\.0\.5|\/srv\//, "nor is it written to the log");
});
test("security headers, no CORS for other origins, and no framework banner", async () => {
  const r = await fetch(base + "/api/health", { headers: { origin: "https://evil.example" } });
  assert.equal(r.headers.get("access-control-allow-origin"), null); assert.equal(r.headers.get("x-powered-by"), null);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff"); assert.equal(r.headers.get("referrer-policy"), "strict-origin-when-cross-origin"); assert.equal(r.headers.get("cross-origin-opener-policy"), "same-origin-allow-popups"); // Google sign-in is configured in these tests
  const csp = r.headers.get("content-security-policy"); assert.match(csp, /default-src 'self'/); assert.match(csp, /frame-ancestors 'none'/); assert.match(csp, /script-src 'self' https:\/\/accounts\.google\.com\/gsi\/client/); assert.doesNotMatch(csp, /script-src[^;]*unsafe/);
  assert.match(r.headers.get("strict-transport-security") || "", /max-age=/);
});

test("the built client is served with the same headers", { skip: !existsSync(new URL("../../client/dist/index.html", import.meta.url)) && "client is not built" }, async () => {
  const r = await fetch(base + "/"); assert.equal(r.status, 200); assert.match(r.headers.get("content-type"), /html/); assert.match(r.headers.get("content-security-policy"), /default-src 'self'/); assert.equal(r.headers.get("cache-control"), "no-cache");
  const s = await fetch(base + "/.well-known/security.txt"); assert.equal(s.status, 200); assert.match(s.headers.get("content-type"), /text\/plain/); assert.match(await s.text(), /^Contact: mailto:/); assert.equal(s.headers.get("cache-control"), "no-cache");
});

test("registration normalises the address and checks the password", async () => {
  reset();
  const ok = await call("POST", "/api/auth/register", { json: { accept: true, email: "  New.Student@Example.COM ", password: "river-lantern-47", name: " Asha \u0007 Reddy " } });
  assert.equal(ok.status, 200); assert.equal(ok.body.token, undefined); assert.equal(ok.body.user.email, "new.student@example.com");
  assert.equal(seen("User.create")[0].args[0].email, "new.student@example.com"); assert.equal(seen("User.create")[0].args[0].name, "Asha Reddy"); assert.match(seen("User.create")[0].args[0].hash, /^\$2[aby]\$12\$/);
  assert.ok(!("emailVerified" in seen("User.create")[0].args[0]), "a password account is not marked verified");
  const dup = await call("POST", "/api/auth/register", { json: { accept: true, email: "NEW.student@example.com", password: "another-long-one-9" } });
  assert.equal(dup.status, 409); assert.doesNotMatch(dup.body.error, /already (registered|exists|in use)/i);
  reset();
  for (const [name, b] of Object.entries({ "object email": { email: { $ne: null }, password: "river-lantern-47" }, "bad email": { email: "nobody", password: "river-lantern-47" }, "short": { email: "a1@example.com", password: "abc" },
    "common": { email: "a2@example.com", password: "password123" }, "over 72 bytes": { email: "a3@example.com", password: "k".repeat(73) }, "object password": { email: "a4@example.com", password: { a: 1 } }, "array password": { email: "a5@example.com", password: ["x"] } })) {
    const r = await call("POST", "/api/auth/register", { json: { accept: true, ...b } }); assert.equal(r.status, 400, name);
  }
  assert.equal(seen("User.create").length, 0);
});

test("sign-in: no operator injection, one message for every failure, and unknown addresses cost a password check", async () => {
  const u = makeUser({ email: "login@example.com" }); const bcrypt = (await import("bcryptjs")).default; u.hash = await bcrypt.hash("river-lantern-47", 4); reset();
  const good = await call("POST", "/api/auth/login", { json: { email: "LOGIN@example.com ", password: "river-lantern-47" } }); assert.equal(good.status, 200); assert.equal(good.body.token, undefined);
  const wrong = await call("POST", "/api/auth/login", { json: { email: "login@example.com", password: "nope-nope-nope" } });
  const t0 = Date.now(); const unknown = await call("POST", "/api/auth/login", { json: { email: "nobody@example.com", password: "nope-nope-nope" } }); const took = Date.now() - t0;
  assert.equal(wrong.status, 401); assert.equal(unknown.status, 401); assert.deepEqual(unknown.body, wrong.body); assert.ok(took >= 60, `an unknown address answered in ${took} ms, which suggests no hash was compared`);
  reset();
  for (const b of [{ email: { $ne: null }, password: { $ne: null } }, { email: { $gt: "" }, password: "river-lantern-47" }, { email: ["login@example.com"], password: "x" }, { email: "login@example.com", password: { $ne: 1 } }, {}]) {
    const r = await call("POST", "/api/auth/login", { json: b }); assert.ok([400, 401].includes(r.status), JSON.stringify(b)); assert.notEqual(r.status, 200);
  }
  assert.ok(seen("User.findOne").every(c => typeof c.args[0].email === "string"), "only strings reach a query");
  const noHash = makeUser({ email: "googleonly@example.com", emailVerified: true }); const r = await call("POST", "/api/auth/login", { json: { email: noHash.email, password: "river-lantern-47" } }); assert.equal(r.status, 401);
});

test("repeated wrong passwords for one account are refused", async () => {
  const email = "lockout@example.com"; let last;
  for (let i = 0; i < 9; i++) last = await call("POST", "/api/auth/login", { json: { email, password: "wrong-wrong-" + i } });
  assert.equal(last.status, 429); assert.match(last.body.error, /Wait a few minutes/);
});

test("a token must be genuine, current and not revoked", async () => {
  const { u, t } = sessionFor(); decks = [];
  assert.equal((await call("GET", "/api/decks", { token: t })).status, 200);
  assert.equal((await call("GET", "/api/decks")).status, 401);
  assert.equal((await call("GET", "/api/decks", { token: "abc.def.ghi" })).status, 401);
  assert.equal((await call("GET", "/api/decks", { token: sign(u, {}, "another-secret") })).status, 401);
  assert.equal((await call("GET", "/api/decks", { token: sign(u, {}, SECRET, { expiresIn: "-1h" }) })).status, 401);
  assert.equal((await call("GET", "/api/decks", { token: sign(u, { v: 5 }) })).status, 401, "a token for another version");
  const none = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url") + "." + Buffer.from(JSON.stringify({ uid: u.id, v: 0 })).toString("base64url") + ".";
  assert.equal((await call("GET", "/api/decks", { token: none })).status, 401, "an unsigned token");
  assert.equal((await call("GET", "/api/decks", { token: sign({ id: hex(), tokenVersion: 0 }) })).status, 401, "an account that does not exist");
  assert.equal((await call("GET", "/api/decks", { token: sign({ id: { $ne: 1 }, tokenVersion: 0 }) })).status, 401, "a malformed user id");
});

test("a token older than a day is renewed in the x-token header", async () => {
  const { u } = sessionFor(); decks = [];
  const fresh = await call("GET", "/api/decks", { token: sign(u) }); assert.equal(fresh.headers.get("x-token"), null);
  const old = await call("GET", "/api/decks", { token: sign(u, { iat: Math.floor(Date.now() / 1000) - 2 * 86400 }) });
  assert.equal(old.status, 200); const renewed = old.headers.get("x-token"); assert.ok(renewed); assert.ok(jwt.decode(renewed).iat > Date.now() / 1000 - 60); assert.equal(jwt.decode(renewed).v, 0);
  const expose = (await fetch(base + "/api/decks", { headers: { authorization: "Bearer " + sign(u), origin: "https://evil.example" } })).headers.get("access-control-allow-origin"); assert.equal(expose, null);
});

test("signing out ends every session for the account", async () => {
  const { t } = sessionFor(); decks = []; reset();
  assert.equal((await call("GET", "/api/decks", { token: t })).status, 200);
  assert.equal((await call("POST", "/api/auth/logout", { token: t })).status, 200); assert.deepEqual(seen("User.findByIdAndUpdate")[0].args[1], { $inc: { tokenVersion: 1 } });
  assert.equal((await call("GET", "/api/decks", { token: t })).status, 401);
});

test("settings accept only listed values", async () => {
  const { t } = sessionFor(); reset();
  for (const b of [{ exam: "Hacker" }, { exam: { $ne: 1 } }, { language: "French" }, { timezone: "Mars/Base" }, { timezone: { a: 1 } }, { timezone: "x".repeat(200) }, { examDate: "2001-01-01" }, { examDate: { $gt: 1 } }, { examDate: "not a date" }]) {
    const r = await call("PATCH", "/api/me", { token: t, json: b }); assert.equal(r.status, 400, JSON.stringify(b));
  }
  assert.equal(seen("User.findByIdAndUpdate").length, 0);
  const ok = await call("PATCH", "/api/me", { token: t, json: { exam: "GATE", language: "Hindi", timezone: "Asia/Kolkata", role: "admin", tokenVersion: 99 } });
  assert.equal(ok.status, 200); const [, set, opts] = seen("User.findByIdAndUpdate")[0].args;
  assert.deepEqual(set, { exam: "GATE", language: "Hindi", timezone: "Asia/Kolkata" }); assert.equal(opts.returnDocument, "after"); assert.ok(!("new" in opts));
});

test("malformed ids are answered with 404 or 400, never a database error", async () => {
  const { t } = sessionFor(); reset();
  for (const id of ["not-an-id", "123", "%7B%22%24ne%22%3A1%7D", "507f1f77bcf86cd79943901"]) assert.equal((await call("DELETE", "/api/decks/" + id, { token: t })).status, 404, id);
  assert.equal(seen("Deck.findOneAndDelete").length, 0);
  assert.equal((await call("DELETE", "/api/decks/" + hex(), { token: t })).status, 404); assert.equal(seen("Deck.findOneAndDelete").length, 1);
  for (const b of [{ deck: "x", card: hex(), grade: 2 }, { deck: hex(), card: { $ne: 1 }, grade: 2 }, { deck: hex(), card: hex(), grade: 9 }, { deck: hex(), card: hex(), grade: 2, certainty: 7 }, {}]) assert.equal((await call("POST", "/api/review", { token: t, json: b })).status, 400, JSON.stringify(b));
  assert.equal(seen("Deck.findOne").length, 0);
});

test("results ignore malformed deck ids and non-integer question numbers", async () => {
  const { t, u } = sessionFor(); reset(); const good = hex();
  const r = await call("POST", "/api/results", { token: t, json: { attempt: "clean-1", topics: [{ topic: "Kinetics", correct: 9, total: 4 }, "x", null, { topic: { a: 1 } }], answers: [null, "x", { topic: "Kinetics", level: 2, right: true, deck: { $ne: 1 }, i: 3, chosen: 1 }],
    seen: [{ deck: "bad", i: 1 }, { deck: { $ne: 1 }, i: 1 }, null, { deck: good, i: 99999 }, { deck: good, i: "$where" }, { deck: good, i: 4 }] } });
  assert.equal(r.status, 200);
  const looked = seen("Result.exists").length; assert.equal((await call("POST", "/api/results", { token: t, json: { attempt: { $ne: 1 }, topics: [], answers: [] } })).status, 400); assert.equal(seen("Result.exists").length, looked, "an id that is not text is not looked up");
  assert.deepEqual(seen("Result.insertMany")[0].args[0].map(x => [x.topic, x.correct, x.total]), [["Kinetics", 4, 4]]);
  const keys = seen("Deck.updateOne").map(c => Object.keys(c.args[1].$set)[0]); assert.deepEqual(keys, ["mcqs.99999.seenAt", "mcqs.4.seenAt"], "only integer indexes are written");
  assert.ok(seen("Deck.updateOne").every(c => c.args[0]._id === good && c.args[0].user === u.id));
  assert.ok(seen("Deck.updateOne").every(c => Object.keys(c.args[1].$set)[0].slice(0, -7) === Object.keys(c.args[0]).find(k => k.startsWith("mcqs.")) && JSON.stringify(Object.values(c.args[0]).at(-1)) === '{"$exists":true}'), "the filter requires the card to exist");
  assert.equal(seen("Attempt.insertMany")[0].args[0][0].deck, "");
});

test("reflections are stored as plain text and capped", async () => {
  const { t } = sessionFor(); reset();
  assert.equal((await call("POST", "/api/reflections", { token: t, json: { text: { $ne: 1 } } })).status, 400); assert.equal((await call("POST", "/api/reflections", { token: t, json: { text: "  \u0000  " } })).status, 400);
  assert.equal((await call("POST", "/api/reflections", { token: t, json: { text: "a\u0000b ".repeat(400) } })).status, 200);
  const text = seen("User.findByIdAndUpdate")[0].args[1].$push.reflections.$each[0].text; assert.ok(text.length <= 500); assert.doesNotMatch(text, /[\u0000-\u001f]/);
});

test("uploads are refused before any job exists", async () => {
  const { t, u } = sessionFor(); decks = []; reset();
  for (const url of ["http://www.youtube.com/watch?v=a", "https://evil.example/watch?v=a", "https://169.254.169.254/", "https://user:pw@www.youtube.com/watch?v=a", { $ne: 1 }]) {
    const r = await call("POST", "/api/upload", { token: t, json: { url } }); assert.equal(r.status, 400, JSON.stringify(url));
  }
  const empty = await call("POST", "/api/upload", { token: t, json: {} }); assert.equal(empty.status, 400);
  const fd = new FormData(); fd.append("file", new Blob(["MZ"], { type: "application/x-msdownload" }), "evil.exe");
  const exe = await call("POST", "/api/upload", { token: t, body: fd }); assert.equal(exe.status, 400); assert.match(exe.body.error, /PowerPoint/);
  assert.equal(seen("Deck.create").length, 0);
  decks = Array.from({ length: 40 }, () => ({ user: u.id, status: "ready", _id: new mongoose.Types.ObjectId() }));
  const full = await call("POST", "/api/upload", { token: t, json: { text: "x".repeat(300) } }); assert.equal(full.status, 400); assert.match(full.body.error, /limit/);
  decks = [1, 2].map(() => ({ user: u.id, status: "stored", _id: new mongoose.Types.ObjectId() }));
  const busy = await call("POST", "/api/upload", { token: t, json: { text: "x".repeat(300) } }); assert.equal(busy.status, 429);
  decks = [1, 2].map(() => ({ user: u.id, status: "stored", _id: mongoose.Types.ObjectId.createFromTime(Math.floor(Date.now() / 1000) - 3600) })); // started an hour ago: no longer counts
  const short = await call("POST", "/api/upload", { token: t, json: { text: "Short note. ".repeat(3) } }); assert.equal(short.status, 400); assert.match(short.body.error, /at least 200 characters/);
  assert.equal(seen("Deck.create").length, 0, "a text that is too short never becomes a job");
  const stale = await call("POST", "/api/upload", { token: t, json: { text: "A note about reaction rates. ".repeat(12) } }); assert.equal(stale.status, 202);
  await new Promise(r => setTimeout(r, 100));
  assert.equal(seen("Deck.create").length, 1);
});

test("an oversize or unreadable request body gets a clear answer", async () => {
  const { t } = sessionFor();
  const big = await call("POST", "/api/reflections", { token: t, json: { text: "x".repeat(200_000) } }); assert.equal(big.status, 413);
  const bad = await call("POST", "/api/reflections", { token: t, body: "{not json", headers: { "content-type": "application/json" } }); assert.equal(bad.status, 400);
  const toolarge = new FormData(); toolarge.append("file", new Blob([Buffer.alloc(51 * 1024 * 1024)]), "big.pdf");
  const r = await call("POST", "/api/upload", { token: t, body: toolarge }); assert.equal(r.status, 413); assert.match(r.body.error, /larger than 50 MB.*Split it/);
});

test("deleting an account removes its data and ends its sessions", async () => {
  const { t, u } = sessionFor(); decks = [{ user: u.id, fileKey: `${u.id}/a.pdf`, status: "ready", _id: hex() }];
  await fs.mkdir(`${process.env.UPLOAD_DIR}/${u.id}`, { recursive: true }); await fs.writeFile(`${process.env.UPLOAD_DIR}/${u.id}/a.pdf`, "x"); reset();
  const r = await call("DELETE", "/api/me", { token: t }); assert.equal(r.status, 200); assert.deepEqual(r.body, { deleted: true, filesNotRemoved: 0 });
  for (const n of ["Deck.deleteMany", "Result.deleteMany", "Attempt.deleteMany", "Score.deleteMany", "User.findByIdAndDelete"]) assert.equal(seen(n).length, 1, n);
  assert.equal(seen("AgentCall.deleteMany").length, 2, "AgentCall is cleared before and after the user is deleted");
  assert.equal(existsSync(`${process.env.UPLOAD_DIR}/${u.id}`), false, "the uploaded files are gone");
  assert.equal((await call("GET", "/api/decks", { token: t })).status, 401);
});

test("start-up clean-up lower-cases old addresses and fails uploads left running", async () => {
  const realUserFind = User.find, realDeckFind = Deck.find, realUpdate = User.updateOne, realDeckUpdate = Deck.updateOne; reset();
  const old = mongoose.Types.ObjectId.createFromTime(Math.floor(Date.now() / 1000) - 3600), recent = new mongoose.Types.ObjectId();
  User.find = () => q([{ _id: "u1", email: "Mixed.Case@Example.com" }, { _id: "u2", email: "fine@example.com" }, { _id: "u3", email: "  Spaced@Example.com " }]);
  Deck.find = () => q([{ _id: old }, { _id: recent }]);
  const clash = []; User.updateOne = async (f, u) => { rec("User.updateOne", f, u); if (f._id === "u3") { const e = new Error("dup"); e.code = 11000; throw e; } };
  Deck.updateOne = async (f, u) => rec("Deck.updateOne", f, u);
  const warn = console.warn; console.warn = m => clash.push(String(m)); try { await housekeeping(); } finally { console.warn = warn; User.find = realUserFind; Deck.find = realDeckFind; User.updateOne = realUpdate; Deck.updateOne = realDeckUpdate; }
  assert.deepEqual(seen("User.updateOne").map(c => [c.args[0]._id, c.args[1].$set.email]), [["u1", "mixed.case@example.com"], ["u3", "spaced@example.com"]], "u2 is already in order and is not touched");
  assert.equal(clash.length, 1); assert.match(clash[0], /Account u3/); assert.doesNotMatch(clash[0], /@/, "a warning names the account id, not the address");
  assert.deepEqual(seen("Deck.updateOne").map(c => [String(c.args[0]._id), c.args[1].$set.status]), [[String(old), "failed"]], "an upload started an hour ago is failed; one started just now is left");
  assert.equal(seen("Result.createIndexes").length, 1, "the unique index on results is requested");
});

test("Google sign-in", async () => {
  const sub = { sub: "g-1", email: "Student@Example.com", email_verified: true, name: "Asha Reddy" };
  googleReply = null; assert.equal((await call("POST", "/api/auth/google", { json: { credential: "x" } })).status, 401, "a token that fails verification");
  googleReply = { ...sub, email_verified: false }; assert.equal((await call("POST", "/api/auth/google", { json: { credential: "x" } })).status, 401, "an address Google has not verified");
  googleReply = { ...sub, email: undefined }; assert.equal((await call("POST", "/api/auth/google", { json: { credential: "x" } })).status, 401);
  assert.equal((await call("POST", "/api/auth/google", { json: { credential: { $ne: 1 } } })).status, 401);
  // a new account
  googleReply = sub; let r = await call("POST", "/api/auth/google", { json: { credential: "x", accept: true } }); assert.equal(r.status, 200); assert.equal(r.body.user.email, "student@example.com");
  const created = [...users.values()].find(x => x.email === "student@example.com"); assert.equal(created.emailVerified, true); assert.ok(!created.hash);
  // an account made with a password, whose address nobody has proved, is neither joined to the Google account nor changed
  const mine = makeUser({ email: "owner@example.com", hash: "$2a$12$somehash", emailVerified: false, tokenVersion: 3 }), held = sign(mine);
  googleReply = { ...sub, sub: "g-2", email: "owner@example.com" }; r = await call("POST", "/api/auth/google", { json: { credential: "x" } }); assert.equal(r.status, 401); assert.equal(r.headers.get("set-cookie"), null);
  assert.deepEqual([mine.hash, mine.emailVerified, mine.tokenVersion, mine.googleId], ["$2a$12$somehash", false, 3, undefined]); assert.equal((await call("GET", "/api/decks", { token: held })).status, 200);
  // the account made above is found again and left as it is
  googleReply = sub; const again = await call("POST", "/api/auth/google", { json: { credential: "x" } }); assert.equal(again.status, 200); assert.equal(again.body.user.email, "student@example.com"); assert.equal(created.tokenVersion, 0);
  // a verified account cannot sign in with a password it does not have
  assert.equal((await call("POST", "/api/auth/login", { json: { email: "student@example.com", password: "river-lantern-47" } })).status, 401);
});

test("rooms: sign-in is checked, and the size of a room is limited", async () => {
  const { u, t } = sessionFor({ name: "Asha" }); const url = base, opts = tok => ({ auth: { token: tok }, transports: ["websocket"], reconnection: false, forceNew: true });
  const refused = await new Promise(res => { const s = connect(url, opts("junk")); s.on("connect_error", e => { s.close(); res(e.message); }); s.on("connect", () => { s.close(); res("connected"); }); }); assert.equal(refused, "auth");
  const stale = sign({ id: u.id, tokenVersion: 9 }); const staleR = await new Promise(res => { const s = connect(url, opts(stale)); s.on("connect_error", e => { s.close(); res(e.message); }); s.on("connect", () => { s.close(); res("connected"); }); }); assert.equal(staleR, "auth");
  const sockets = []; const open = async tok => new Promise((res, rej) => { const s = connect(url, opts(tok)); s.on("connect", () => { sockets.push(s); res(s); }); s.on("connect_error", rej); });
  const a = await open(t); const states = []; a.on("room:state", s => states.push(s));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const [alpha, beta, gamma] = [await roomFor(t), await roomFor(t), await roomFor(t)];
  a.emit("room:join", { $ne: 1 }); a.emit("room:join", "bad room!"); a.emit("room:join", alpha.ticket); a.emit("room:join", beta.ticket); a.emit("room:join", gamma.ticket); await wait(150);
  assert.deepEqual(states.map(s => s.room).sort(), [alpha.code, beta.code].sort(), "one connection joins two rooms at most");
  a.emit("room:progress", alpha.code, { done: 99999, total: -5 }); a.emit("room:progress", alpha.code, null); a.emit("room:progress", { x: 1 }, {}); await wait(100);
  const last = states.filter(s => s.room === alpha.code).at(-1); assert.equal(last.members[0].done, 1000); assert.equal(last.members[0].total, 1000);
  const crowded = await roomFor(t), many = []; for (let i = 0; i < 41; i++) { const x = sessionFor({ name: "S" + String(i).padStart(2, "0") }); many.push(await open(x.t)); const k = (await roomFor(x.t, crowded.code))?.ticket; if (k) many.at(-1).emit("room:join", k); await wait(5); }
  await wait(250); const crowd = []; const probe = many[0]; probe.on("room:state", s => crowd.push(s)); probe.emit("room:progress", crowded.code, { done: 1, total: 2 }); await wait(150);
  assert.equal(crowd.at(-1).members.length, 40, "the forty-first person is not added");
  sockets.forEach(s => s.close());
});

// ======================= second round: cookies, duplicate submissions, dates, deletion, rooms, error text =======================

test("a sign-in is a cookie the page cannot read, and the token is not accepted in any other form", async () => {
  const email = "cookie@example.com"; const u = makeUser({ email }); const bcrypt = (await import("bcryptjs")).default; u.hash = await bcrypt.hash("river-lantern-47", 4);
  const r = await fetch(base + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "river-lantern-47" }) });
  const body = await r.json(), set = r.headers.get("set-cookie"); assert.equal(r.status, 200); assert.equal(body.user.hasPassword, true);
  assert.match(set, new RegExp(`^${COOKIE}=[A-Za-z0-9._-]+;`)); for (const flag of ["HttpOnly", "SameSite=Strict", "Secure", "Path=/", "Max-Age=604800"]) assert.match(set, new RegExp(flag), flag);
  const jar = set.split(";")[0].split("=")[1]; decks = [];
  assert.equal((await call("GET", "/api/decks", { headers: withCookie(jar) })).status, 200, "a cookie signs in a read");
  assert.equal((await call("GET", "/api/decks", { headers: withCookie("not-a-token-at-all") })).status, 401);
  const bad = await fetch(base + "/api/decks", { headers: withCookie("not-a-token-at-all") }); assert.match(bad.headers.get("set-cookie") || "", /ff_session=;/, "a bad cookie is cleared");
  // anything that changes data needs the app's own header as well as the cookie
  const noHeader = await call("POST", "/api/reflections", { headers: withCookie(jar), json: { text: "hello there" } }); assert.equal(noHeader.status, 403); assert.match(noHeader.body.error, /did not come from the FocusFlow app/);
  const withHeader = await call("POST", "/api/reflections", { headers: withCookie(jar, APP), json: { text: "hello there" } }); assert.equal(withHeader.status, 200);
  const wrongValue = await call("POST", "/api/reflections", { headers: withCookie(jar, { "x-requested-with": "XMLHttpRequest" }), json: { text: "hello there" } }); assert.equal(wrongValue.status, 403);
  // a token in a header is a different kind of credential and needs no such header
  assert.equal((await call("POST", "/api/reflections", { token: jar, json: { text: "hello there" } })).status, 200);
  assert.equal((await call("DELETE", "/api/decks/" + hex(), { headers: withCookie(jar) })).status, 403, "deleting with a cookie alone is refused too");
});

test("the Authorization header must be exactly Bearer <token>", async () => {
  const { t } = sessionFor(); decks = [];
  const ask = h => fetch(base + "/api/decks", { headers: h }).then(r => r.status);
  assert.equal(await ask({ authorization: "Bearer " + t }), 200); assert.equal(await ask({ authorization: "bearer " + t }), 200, "the scheme name is not case-sensitive");
  for (const h of ["XXXXXXX" + t, "Token " + t, "Bearer  " + t, "Bearer " + t + " extra", "Bearer", t, "Basic " + t, "Bearer " + t.slice(0, 8)]) assert.equal(await ask({ authorization: h }), 401, h.slice(0, 20));
  assert.equal(await ask({ authorization: "Token " + t, cookie: `${COOKIE}=${t}` }), 401, "a bad header is not rescued by a good cookie");
  assert.equal(await ask({ authorization: "Bearer " + t, cookie: `${COOKIE}=garbage-garbage` }), 200, "a good header is used before the cookie");
});

test("a cookie sign-in is renewed in the cookie, and sign-out clears it and closes open connections", async () => {
  const { u } = sessionFor(); decks = []; const st0 = Math.floor(Date.now() / 1000) - 2 * 86400, old = sign(u, { iat: st0, st: st0 });
  const r = await fetch(base + "/api/decks", { headers: withCookie(old) }); assert.equal(r.status, 200);
  assert.match(r.headers.get("set-cookie"), new RegExp(`^${COOKIE}=`)); assert.equal(r.headers.get("x-token"), null);
  const renewed = jwt.decode(r.headers.get("set-cookie").split(";")[0].split("=")[1]); assert.ok(renewed.iat > Date.now() / 1000 - 60); assert.equal(renewed.st, st0, "the time of the sign-in is kept");
  // a socket opened with the cookie is closed when the account signs out
  const before = sign(u); // issued before the sign-out, so it carries the old token version
  const s = connect(base, { transports: ["websocket"], reconnection: false, forceNew: true, extraHeaders: withCookie(before) });
  await new Promise((res, rej) => { s.on("connect", res); s.on("connect_error", rej); });
  const closed = new Promise(res => s.on("disconnect", reason => res(reason)));
  const out = await fetch(base + "/api/auth/logout", { method: "POST", headers: withCookie(before, APP) }); assert.equal(out.status, 200); assert.match(out.headers.get("set-cookie"), /ff_session=;/);
  assert.equal(await Promise.race([closed, new Promise(r => setTimeout(() => r("still open"), 3000))]), "io server disconnect");
  assert.equal((await call("GET", "/api/decks", { token: before })).status, 401, "the old token no longer works");
});

test("a page on another site cannot open a connection", async () => {
  const { t } = sessionFor(); const attempt = origin => new Promise(res => { const s = connect(base, { transports: ["websocket"], reconnection: false, forceNew: true, extraHeaders: { cookie: `${COOKIE}=${t}`, ...(origin && { origin }) } });
    s.on("connect", () => { s.close(); res("connected"); }); s.on("connect_error", () => { s.close(); res("refused"); }); });
  assert.equal(await attempt("https://evil.example"), "refused"); assert.equal(await attempt(base), "connected"); assert.equal(await attempt(null), "connected");
});

test("a connection ends when the sign-in does", async () => {
  const { u } = sessionFor(); const short = jwt.sign({ uid: u.id, v: 0, st: Math.floor(Date.now() / 1000) }, SECRET, { algorithm: "HS256", expiresIn: 2 });
  const s = connect(base, { transports: ["websocket"], reconnection: false, forceNew: true, auth: { token: short } });
  await new Promise((res, rej) => { s.on("connect", res); s.on("connect_error", rej); }); const t0 = Date.now();
  const reason = await Promise.race([new Promise(res => s.on("disconnect", r => res(r))), new Promise(r => setTimeout(() => r("still open"), 5000))]);
  assert.equal(reason, "io server disconnect"); assert.ok(Date.now() - t0 < 4500);
});

test("a member of a study room without a name is shown as Student, never as an email prefix", async () => {
  const named = sessionFor({ name: "Asha Reddy", email: "asha.private@example.com" }), unnamed = sessionFor({ email: "ravi.secret@example.com", name: undefined }), blank = sessionFor({ email: "mina.hidden@example.com", name: "  \u0007 " });
  const opts = tok => ({ auth: { token: tok }, transports: ["websocket"], reconnection: false, forceNew: true });
  const open = tok => new Promise((res, rej) => { const s = connect(base, opts(tok)); s.on("connect", () => res(s)); s.on("connect_error", rej); });
  const sockets = await Promise.all([named, unnamed, blank].map(x => open(x.t))); let state; sockets[0].on("room:state", s => { state = s; });
  const shared = await roomFor(named.t, undefined); sockets[0].emit("room:join", shared.ticket);
  for (const [i, x] of [unnamed, blank].entries()) sockets[i + 1].emit("room:join", (await roomFor(x.t, shared.code)).ticket); await new Promise(r => setTimeout(r, 400));
  assert.deepEqual(state.members.map(m => m.name).sort(), ["Asha Reddy", "Student", "Student"]);
  const everything = JSON.stringify(state); for (const leak of ["ravi", "secret", "mina", "hidden", "example.com", "@"]) assert.ok(!everything.includes(leak), leak);
  sockets.forEach(s => s.close());
});

test("the exam date must be a real day in a sensible range", async () => {
  const { t } = sessionFor({ timezone: "Asia/Kolkata" }); reset(); const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // the learner's today, not UTC
  for (const v of ["+010000-01-01", "2027", "Jan 5 2027 10:00 PST", "2027-02-30", "2027-1-5", " " + day(30), day(30) + "T00:00:00Z", "２０２７-01-05", "9999-12-31", day(2200), 20270105, true, ["2027-01-05"]])
    assert.equal((await call("PATCH", "/api/me", { token: t, json: { examDate: v } })).status, 400, JSON.stringify(v));
  assert.equal(seen("User.findByIdAndUpdate").length, 0);
  const ok = await call("PATCH", "/api/me", { token: t, json: { examDate: day(30) } }); assert.equal(ok.status, 200); assert.equal(seen("User.findByIdAndUpdate")[0].args[1].examDate.toISOString().slice(0, 10), day(30));
  assert.equal((await call("PATCH", "/api/me", { token: t, json: { examDate: day(0) } })).status, 200, "today is allowed");
});

test("the exam date rule follows the learner's calendar day at a fixed instant", async t0 => {
  const { t } = sessionFor({ timezone: "Asia/Kolkata" }); reset(); t0.mock.method(Date, "now", () => Date.parse("2026-12-20T18:37:00Z")); // 00:07 on 21 December in India, still 20 December in UTC
  assert.equal((await call("PATCH", "/api/me", { token: t, json: { examDate: "2026-12-21" } })).status, 200, "the learner's today is accepted");
  const yesterday = await call("PATCH", "/api/me", { token: t, json: { examDate: "2026-12-20" } }); assert.equal(yesterday.status, 400, "yesterday is refused");
  assert.match(yesterday.body.error, /today or later/);
});

test("changing the exam date rebuilds a plan that was made for the old one", async () => {
  const { u, t } = sessionFor({ examDate: new Date(Date.now() + 20 * 864e5), plan: { source: "agents", days: [{ date: "2020-01-01", tasks: [] }] } }); reset();
  decks = [{ user: u.id, status: "ready", _id: hex(), cards: [{ topic: "Kinetics" }, { topic: "Kinetics" }, { topic: "Equilibrium" }] }];
  const later = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10);
  const r = await call("PATCH", "/api/me", { token: t, json: { examDate: later } }); assert.equal(r.status, 200); assert.equal(r.body.planReset, true);
  assert.equal(u.plan.source, "starter", "an agent's plan for the old date was replaced"); assert.ok(u.plan.days.at(-1).date <= later);
  const again = await call("PATCH", "/api/me", { token: t, json: { examDate: later } }); assert.equal(again.body.planReset, false, "the same date changes nothing");
  const same = await call("PATCH", "/api/me", { token: t, json: { language: "Hindi" } }); assert.equal(same.body.planReset, false);
});

test("two submissions of one attempt at the same moment are stored once, and the second is refused with 409", async () => {
  const { t } = sessionFor(); reset(); slow = 150; const body = { attempt: "paper-1", topics: [{ topic: "Kinetics", correct: 3, total: 4 }], answers: [{ topic: "Kinetics", level: 2, right: true, i: 0, chosen: 1 }] };
  const results = await Promise.all(Array.from({ length: 12 }, () => call("POST", "/api/results", { token: t, json: body })));
  assert.equal(results.filter(x => x.status === 200).length, 1); assert.equal(results.filter(x => x.status === 409).length, 11); assert.match(results.find(x => x.status === 409).body.error, /already being saved/);
  assert.equal(seen("Result.insertMany").length, 1, "stored once"); assert.equal(seen("Attempt.insertMany").length, 1);
  slow = 0; const later = await call("POST", "/api/results", { token: t, json: body }); assert.deepEqual(later.body, { ok: true, duplicate: true }); assert.equal(seen("Result.insertMany").length, 1, "a later repeat is not stored either");
  const other = await call("POST", "/api/results", { token: t, json: { ...body, attempt: "paper-2" } }); assert.equal(other.status, 200); assert.equal(seen("Result.insertMany").length, 2, "another attempt is stored");
  const none = await Promise.all([1, 2].map(() => call("POST", "/api/results", { token: t, json: { topics: body.topics } }))); assert.deepEqual(none.map(x => x.status), [400, 400], "an attempt with no id is refused");
});

test("a submission that another process stored first (duplicate key) is treated as a repeat", async () => {
  const { t } = sessionFor(); reset(); insertFails = Object.assign(new Error("E11000 duplicate key"), { code: 11000 });
  const r = await call("POST", "/api/results", { token: t, json: { attempt: "paper-9", topics: [{ topic: "Kinetics", correct: 1, total: 2 }], answers: [] } });
  assert.deepEqual(r.body, { ok: true, duplicate: true }); assert.equal(seen("Attempt.insertMany").length, 0, "the answers are not stored a second time");
  insertFails = new Error("E11000 collection: focusflow.results index: secret_internal_name"); const e = await call("POST", "/api/results", { token: t, json: { attempt: "paper-8", topics: [{ topic: "K", correct: 1, total: 2 }] } });
  assert.equal(e.status, 500); assert.doesNotMatch(JSON.stringify(e.body), /E11000|secret_internal_name|focusflow/);
});

test("results are keyed by a unique index that is built on purpose, not by accident", () => {
  assert.equal(Result.schema.options.autoIndex, false);
  const [fields, options] = Result.schema.indexes().find(([f]) => f.attempt === 1); assert.deepEqual(fields, { user: 1, attempt: 1, topic: 1 }); assert.equal(options.unique, true); assert.deepEqual(options.partialFilterExpression, { attempt: { $gt: "" } });
});

test("the test route answers a duplicate in flight with 409 and shows only messages meant for the learner", async () => {
  const { t } = sessionFor({ examDate: new Date(Date.now() + 30 * 864e5) }); reset(); slow = 150; const body = { attempt: "mock-1", topics: [{ topic: "Kinetics", correct: 1, total: 4 }], answers: [] };
  const both = await Promise.all([call("POST", "/api/test/submit", { token: t, json: body }), call("POST", "/api/test/submit", { token: t, json: body })]);
  assert.deepEqual(both.map(x => x.status).sort(), [200, 409], "one request goes on, with no agents service running; the other is refused");
  assert.equal(both.find(x => x.status === 200).body.source, "planner"); assert.equal(seen("Result.insertMany").length, 1);
  slow = 0; insertFails = new Error("MongoServerError: connection <10.0.0.5:27017> secret_host closed"); const leak = await call("POST", "/api/test/submit", { token: t, json: { ...body, attempt: "mock-2" } });
  assert.equal(leak.status, 500); assert.doesNotMatch(JSON.stringify(leak.body), /Mongo|10\.0\.0\.5|secret_host/); assert.match(leak.body.error, /Try again/);
});

test("a failed upload tells the learner what to do and nothing about the server", async () => {
  const { t } = sessionFor(); decks = []; reset();
  const s = connect(base, { auth: { token: t }, transports: ["websocket"], reconnection: false, forceNew: true }); await new Promise((res, rej) => { s.on("connect", res); s.on("connect_error", rej); });
  const events = []; s.on("job", e => events.push(e));
  const fake = new FormData(); fake.append("file", new Blob(["this is not a pdf at all"]), "notes.pdf");
  const refused = await call("POST", "/api/upload", { token: t, body: fake }); assert.equal(refused.status, 400); assert.match(refused.body.error, /not really a \.pdf file/);
  const real = globalThis.fetch;
  globalThis.fetch = async (url, o) => (String(url).includes("/extract") ? new Response(JSON.stringify({ detail: "That PDF is damaged and could not be opened. Save it again and upload it." }), { status: 422 }) : real(url, o));
  try {
    const fd = new FormData(); fd.append("file", new Blob(["%PDF-1.7 broken"]), "notes.pdf");
    assert.equal((await call("POST", "/api/upload", { token: t, body: fd })).status, 202); await new Promise(r => setTimeout(r, 800));
  } finally { globalThis.fetch = real; }
  const failed = events.find(e => e.stage === "failed"); assert.ok(failed); assert.match(failed.error, /damaged and could not be opened/); assert.doesNotMatch(failed.error, /pdfium|Error:|\.js:\d/);
  const fd2 = new FormData(); fd2.append("file", new Blob(["tiny"]), "notes.txt"); events.length = 0; assert.equal((await call("POST", "/api/upload", { token: t, body: fd2 })).status, 202); await new Promise(r => setTimeout(r, 500));
  assert.match(events.find(e => e.stage === "failed").error, /too little text/);
  const fd3 = new FormData(); fd3.append("file", new Blob(["x".repeat(300)], { type: "application/pdf" }), "plain.txt"); events.length = 0; assert.equal((await call("POST", "/api/upload", { token: t, body: fd3 })).status, 202); await new Promise(r => setTimeout(r, 500));
  assert.ok(events.some(e => e.stage === "summarising"), "a .txt file is read as text even if the browser calls it a PDF");
  s.close();
});

test("deleting an account clears an AgentCall written late and each upload's checkpoints", async () => {
  const { t, u } = sessionFor(); const id = hex(); decks = [{ user: u.id, status: "ready", _id: id }]; reset();
  const store = [{ user: u.id, route: "/summarise" }], saved = { create: AgentCall.create, del: AgentCall.deleteMany, gone: User.findByIdAndDelete };
  const { saverFor } = await import("../intake/pipeline.js"), proto = Object.getPrototypeOf(saverFor(mongoose.connection)), threads = [], real = proto.deleteThread; proto.deleteThread = async n => { threads.push(n); };
  AgentCall.deleteMany = async f => { rec("AgentCall.deleteMany", f); for (let i = store.length - 1; i >= 0; i--) if (String(store[i].user) === String(f.user)) store.splice(i, 1); };
  User.findByIdAndDelete = x => { saved.gone(x); store.push({ user: u.id, route: "/tag", late: true }); return q(null); }; // a job's record arrives between the two sweeps
  try { const r = await call("DELETE", "/api/me", { token: t }); assert.equal(r.status, 200); assert.equal(store.length, 0, "the late record is cleared"); assert.equal(threads.filter(n => n === id).length, 2, "the deck's checkpoint thread is cleared in both sweeps"); }
  finally { AgentCall.deleteMany = saved.del; User.findByIdAndDelete = saved.gone; proto.deleteThread = real; }
});

test("a refused S3 listing keeps the account and its data, and the deletion can be retried", async () => {
  const { t, u } = sessionFor(); decks = [{ user: u.id, fileKey: `${u.id}/a.pdf`, status: "ready", _id: hex() }]; reset();
  const was = { ...storage }; let refuse = true; const keys = new Set([`${u.id}/a.pdf`]);
  storage.client = { send: async cmd => { const n = cmd.constructor.name; if (refuse) throw Object.assign(new Error("AccessDenied"), { name: "AccessDenied" });
    if (n === "ListObjectsV2Command") return { Contents: [...keys].map(Key => ({ Key })) }; keys.clear(); return {}; } }; storage.bucket = "b";
  try {
    const r = await call("DELETE", "/api/me", { token: t }); assert.equal(r.status, 502); assert.equal(r.body.deleted, false); assert.equal(r.body.code, "files");
    for (const n of ["User.findByIdAndDelete", "Deck.deleteMany", "AgentCall.deleteMany", "Material.deleteMany"]) assert.equal(seen(n).length, 0, n + " not called");
    assert.ok(users.has(u.id), "the account is still there"); assert.equal((await call("GET", "/api/decks", { token: t })).status, 200, "the session still works");
    refuse = false; const again = await call("DELETE", "/api/me", { token: t }); assert.equal(again.status, 200); assert.deepEqual(again.body, { deleted: true, filesNotRemoved: 0 }); assert.equal(keys.size, 0); assert.equal(users.has(u.id), false);
  } finally { Object.assign(storage, was); }
});

test("deleting an account needs the password, or a recent sign-in when there is no password", async () => {
  const bcrypt = (await import("bcryptjs")).default; const withPw = makeUser({ email: "del@example.com", hash: await bcrypt.hash("river-lantern-47", 4) }); const t = sign(withPw); reset();
  assert.equal((await call("DELETE", "/api/me", { token: t })).status, 403); assert.equal((await call("DELETE", "/api/me", { token: t, json: { password: "wrong-wrong-wrong" } })).status, 403);
  const refused = await call("DELETE", "/api/me", { token: t, json: { password: { $ne: 1 } } }); assert.equal(refused.status, 403); assert.equal(refused.body.code, "password"); assert.equal(seen("User.findByIdAndDelete").length, 0);
  assert.equal((await call("DELETE", "/api/me", { token: t, json: { password: "river-lantern-47" } })).status, 200); assert.equal(seen("User.findByIdAndDelete").length, 1);
  const g = makeUser({ email: "g@example.com", emailVerified: true }); reset(); const stale = sign(g, { st: Math.floor(Date.now() / 1000) - 3600 });
  const old = await call("DELETE", "/api/me", { token: stale }); assert.equal(old.status, 403); assert.equal(old.body.code, "recent-sign-in"); assert.equal(seen("User.findByIdAndDelete").length, 0);
  assert.equal((await call("DELETE", "/api/me", { token: sign(g) })).status, 200);
  const renewedOld = await call("GET", "/api/decks", { token: sign(makeUser({ emailVerified: true }), { st: Math.floor(Date.now() / 1000) - 3600, iat: Math.floor(Date.now() / 1000) - 2 * 86400 }) }); assert.equal(renewedOld.status, 200);
});

test("deleting attempts are limited", async () => {
  const { t } = sessionFor({ hash: "$2a$04$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234" }); let last; for (let i = 0; i < 9; i++) last = await call("DELETE", "/api/me", { token: t, json: { password: "wrong-wrong-" + i } });
  assert.equal(last.status, 429);
});

test("the list of uploads does not include where the files are stored, and nothing personal is cached", async () => {
  const { t } = sessionFor(); decks = []; reset(); const r = await fetch(base + "/api/decks", { headers: { authorization: "Bearer " + t } });
  assert.equal(r.headers.get("cache-control"), "no-store"); assert.ok(seen("select").some(c => /-fileKey/.test(c.args[0])), "fileKey is left out of the query");
});

test("a longer secret is required in production", async () => {
  const { spawnSync } = await import("node:child_process"); const run = env => spawnSync(process.execPath, ["-e", 'process.env.FOCUSFLOW_TEST="1"; import("./index.js").then(()=>process.exit(0))'], { cwd: new URL("..", import.meta.url).pathname, env: { PATH: process.env.PATH, NODE_ENV: "production", ...env }, encoding: "utf8" });
  assert.match(run({ JWT_SECRET: "short", AGENTS_TOKEN: "a-long-enough-token-1234" }).stderr, /JWT_SECRET is too short/);
  assert.match(run({ JWT_SECRET: "x".repeat(40), AGENTS_TOKEN: "short" }).stderr, /AGENTS_TOKEN is too short/);
  assert.equal(run({ JWT_SECRET: "x".repeat(40), AGENTS_TOKEN: "a-long-enough-token-1234" }).status, 0);
});

test("a submitted paper is marked under the learner's exam rule, from the answers in their own deck", async () => {
  const { t, u } = sessionFor({ examDate: new Date(Date.now() + 30 * 864e5), exam: "JEE" }); reset();
  const deckId = hex(); decks = [{ _id: deckId, id: deckId, user: u._id, status: "ready", mcqs: [{ topic: "Kinetics", answer: 2 }, { topic: "Kinetics", answer: 0 }, { topic: "Optics", answer: 1 }] }];
  // The browser claims every answer was right; the deck says otherwise for question 1. Question 2 was never chosen.
  const answers = [{ topic: "Kinetics", deck: deckId, i: 0, chosen: 2, right: true, level: 3, kind: "mixed" }, { topic: "Kinetics", deck: deckId, i: 1, chosen: 3, right: true, level: 2, kind: "mixed" }, { topic: "Optics", deck: deckId, i: 2, chosen: -1, right: true, level: 1, kind: "mixed" }, { topic: "Kinetics", deck: deckId, level: 2, right: true, kind: "recall" }];
  const body = { attempt: "mock-score-1", topics: [{ topic: "Kinetics", correct: 2, total: 2 }, { topic: "Optics", correct: 1, total: 1 }], answers };
  const res = await call("POST", "/api/test/submit", { token: t, json: body }); assert.ok([200, 502].includes(res.status), String(res.status)); // 502: no agents service here, after the marks are stored
  const rows = seen("Attempt.insertMany")[0].args[0]; assert.deepEqual(rows.filter(x => x.kind === "mixed").map(x => [x.outcome, x.marks, x.penalty]), [["correct", 4, 0], ["wrong", -1, 1], ["unattempted", 0, 0]]);
  assert.equal(rows.find(x => x.kind === "recall").outcome, undefined, "recall cards are not marked");
  const sc = seen("Score.updateOne")[0].args[1].$setOnInsert; assert.deepEqual([sc.rule, sc.marks, sc.penalty, sc.net, sc.maxMarks, sc.correct, sc.wrong, sc.unattempted], ["JEE_MAIN", 4, 1, 3, 12, 1, 1, 1]);
  assert.equal(seen("Score.updateOne")[0].args[0].attempt, "mock-score-1"); decks = [];
});

test("the profile names the marking rule for the learner's exam", async () => {
  for (const [exam, id] of [["GATE", "GATE"], ["JEE", "JEE_MAIN"], ["NEET", "NEET"], ["Other", "generic"]]) {
    const { t } = sessionFor({ examDate: new Date(Date.now() + 30 * 864e5) }); const me = await call("PATCH", "/api/me", { token: t, json: { exam } });
    assert.equal(me.status, 200, String(exam)); assert.equal(me.body.user.scoring.id, id, String(exam)); assert.match(me.body.user.scoring.line, /^Marking:/);
  }
});

test("a paper saved after a reload is submitted once; a second submit is refused with 409, and the plan does not depend on the model", async () => {
  const { t } = sessionFor({ examDate: new Date(Date.now() + 30 * 864e5) }); reset();
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opt) => (String(url).includes("/explain") ? new Response("{}", { status: 500 }) : real(url, opt));
  try {
    const body = { attempt: "resume-1", elapsed: 754.9, topics: [{ topic: "Kinetics", correct: 1, total: 1 }], answers: [{ topic: "Kinetics", level: 2, right: true, kind: "recall" }] };
    const first = await call("POST", "/api/test/submit", { token: t, json: body }); assert.equal(first.status, 200, "the plan is made in code, so a paper is finished even when the model fails");
    assert.equal(first.body.source, "planner"); assert.equal(first.body.note, undefined);
    assert.equal(seen("Result.insertMany").length, 1); assert.equal(seen("Score.updateOne")[0].args[1].$setOnInsert.seconds, 754, "the time spent is kept with the marks");
    const again = await call("POST", "/api/test/submit", { token: t, json: body }); assert.equal(again.status, 409); assert.equal(again.body.submitted, true);
    const other = await call("POST", "/api/test/submit", { token: t, json: { ...body, attempt: "resume-2", elapsed: -5 } }); assert.equal(other.status, 200, "another paper is its own attempt");
    assert.equal(seen("Score.updateOne").find(c => c.args[0].attempt === "resume-2" && c.args[1].$setOnInsert).args[1].$setOnInsert.seconds, undefined, "a negative time is dropped");
  } finally { globalThis.fetch = real; }
});

test("after a mock test the plan is made and saved in code without a model; the Analyst and the Planner then explain it and change nothing", async () => {
  const real = globalThis.fetch, find = Attempt.find, sent = []; let status = 200;
  Attempt.find = () => q([3, 3, 1].map(certainty => ({ topic: "Kinetics", right: false, certainty, at: new Date() })));
  globalThis.fetch = async (url, opt) => { if (!String(url).endsWith("/explain-plan")) return real(url, opt); sent.push([new URL(url).pathname, JSON.parse(opt.body)]);
    return new Response(JSON.stringify({ turns: [{ who: "Analyst", text: Array(90).fill("word").join(" ") }, { who: "Planner", text: "The days are set." }], score: { net: 99 }, weakTopics: [], days: [{ date: "2000-01-01", minutes: 999, tasks: [] }] }), { status, headers: { "content-type": "application/json" } }); };
  try {
    const { t, u } = sessionFor({ exam: "JEE", examDate: new Date(Date.now() + 40 * 864e5) });
    const r = await call("POST", "/api/test/submit", { token: t, json: { attempt: "note-1", topics: [], answers: [] } });
    assert.equal(r.status, 200); assert.equal(r.body.source, "planner"); assert.equal(r.body.weakTopics[0].topic, "Kinetics"); assert.equal(sent.length, 0, "the result does not wait for a model");
    assert.ok(r.body.days.length > 30 && r.body.days.every(d => d.date > "2000-01-01" && d.minutes <= 180), "the days are the planner's");
    const before = JSON.stringify(u.plan), scores = seen("Score.updateOne").length;
    const e = await call("POST", "/api/plan/explain", { token: t, json: {} }); assert.equal(e.status, 200); assert.deepEqual(Object.keys(e.body), ["turns"]);
    assert.deepEqual(e.body.turns.map(x => [x.who, x.text.split(" ").length]), [["Analyst", 60], ["Planner", 4]]);
    assert.equal(sent[0][0], "/explain-plan"); assert.deepEqual(sent[0][1].weakTopics[0], { topic: "Kinetics", attempts: 3, correct: 0, accuracy: 0, confidentErrors: 2 });
    status = 500; assert.ok((await call("POST", "/api/plan/explain", { token: t, json: {} })).status >= 500);
    assert.equal(JSON.stringify(u.plan), before, "neither an answer nor a failure touches the plan"); assert.equal(seen("Score.updateOne").length, scores, "nor a mark");
  } finally { globalThis.fetch = real; Attempt.find = find; }
});

test("the confidence figures come from stored attempts, and an answer without a level is kept as not stated", async () => {
  const { t } = sessionFor(); reset(); const realFind = Attempt.find, hour = n => new Date(Date.now() - n * 36e5);
  Attempt.find = f => (rec("Attempt.find", f), q([{ certainty: 3, right: false, at: hour(2) }, { certainty: 3, right: true, at: hour(3) }, { certainty: 2, right: false, at: hour(4) }, { certainty: 0, right: false, at: hour(5) }]));
  try {
    const r = await call("GET", "/api/confidence", { token: t }); assert.equal(r.status, 200);
    assert.deepEqual(r.body, { days: 7, answers: 4, stated: 3, notStated: 1, certainMisses: 1, sureMisses: 2 });
    assert.ok(seen("Attempt.find")[0].args[0].at.$gt instanceof Date, "only the last seven days are read");
    const cal = await call("GET", "/api/calibration", { token: t }); assert.equal(cal.status, 200, "an answer with no level does not break the calibration");
    assert.deepEqual(cal.body.map(b => b.n), [0, 1, 2], "the levels 1, 2 and 3 count only answers that stated one");
  } finally { Attempt.find = realFind; }
});

test("a confidence outside 0 to 3 is refused on a review and cleaned on a paper", async () => {
  const { t, u } = sessionFor({ examDate: new Date(Date.now() + 30 * 864e5) }); reset();
  for (const certainty of [4, -1, 1.5, "3", null]) { const r = await call("POST", "/api/review", { token: t, json: { deck: hex(), card: hex(), grade: 2, certainty } }); assert.equal(r.status, 400, String(certainty)); }
  const real = globalThis.fetch; globalThis.fetch = async (url, o) => (String(url).includes("/explain") ? new Response(JSON.stringify({ days: [] }), { status: 200, headers: { "content-type": "application/json" } }) : real(url, o));
  try {
    const answers = [{ topic: "K", level: 9, right: true, kind: "recall" }, { topic: "K", level: 3, right: false, kind: "recall" }, { topic: "K", level: 0, right: true, kind: "recall" }];
    const r = await call("POST", "/api/test/submit", { token: t, json: { attempt: "conf-1", topics: [{ topic: "K", correct: 2, total: 3 }], answers } }); assert.equal(r.status, 200);
    assert.deepEqual(seen("Attempt.insertMany")[0].args[0].map(x => x.certainty), [0, 3, 0], "9 becomes not stated; 0 stays not stated");
  } finally { globalThis.fetch = real; } void u;
});

test("the server's own query operators survive the filter sanitising", async () => {
  reset(); const { t } = sessionFor({ examDate: new Date(Date.now() + 30 * 864e5), exam: "GATE", timezone: "Asia/Kolkata" }); const deck = hex();
  const filters = [], find = Attempt.find; Attempt.find = f => { filters.push([Attempt, f]); return q([]); };
  await call("GET", "/api/confidence", { token: t });
  await call("POST", "/api/test/submit", { token: t, json: { attempt: "cast-1", topics: [], answers: [{ topic: "T", deck, i: 0, chosen: 1, level: 2, kind: "mixed" }] } });
  Attempt.find = find;
  filters.push(...seen("Deck.find").map(c => [Deck, c.args[0]]).filter(([, f]) => f._id));
  assert.equal(filters.filter(([m]) => m === Deck).length, 2, "the marking and the notebook each look up the decks"); assert.ok(filters.some(([, f]) => f.at), "the confidence filter was recorded");
  for (const [model, f] of filters) { const x = mongoose.Model.find.call(model, f); x._castConditions(); assert.ok(!x.error(), `${model.modelName} ${String(x.error()?.message)}`); }
});

test("an upload files its cards under syllabus units in one call; unknown ids and a failed call leave them unmapped", async () => {
  const real = globalThis.fetch; let tagged = 0, answer = 200;
  const reply = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
  globalThis.fetch = async (url, o) => {
    if (String(url).includes("/summarise")) return reply({ summary: "s", outline: [], mcqs: [], cards: [{ topic: "Sets", q: "a?", a: "b" }, { topic: "Poetry", q: "c?", a: "d" }], covered: 300, total: 300 });
    if (!String(url).endsWith("/tag")) return real(url, o);
    tagged++; const sent = JSON.parse(o.body).topics; assert.equal(sent.length, 54); assert.ok(sent.every(u => u.topics.length), "the local tagger needs the topic lines");
    return reply({ tags: [{ card: 0, topicId: "jee-math-01" }, { card: 1, topicId: "made-up" }] }, answer);
  };
  const upload = async exam => { const { t } = sessionFor({ exam }); decks = []; const fd = new FormData(); fd.append("file", new Blob(["x".repeat(300)]), "n.txt");
    assert.equal((await call("POST", "/api/upload", { token: t, body: fd })).status, 202); await new Promise(r => setTimeout(r, 300)); return decks[0]; };
  try {
    const d = await upload("JEE"); assert.equal(d.status, "ready"); assert.deepEqual(d.cards.map(c => c.topicId), ["jee-math-01", undefined]); assert.equal(tagged, 1);
    answer = 500; const failed = await upload("JEE"); assert.equal(failed.status, "ready", "the upload does not depend on the tags"); assert.deepEqual(failed.cards.map(c => c.topicId), [undefined, undefined]);
    const other = await upload("Other"); assert.equal(other.status, "ready"); assert.equal(tagged, 2, "without a syllabus there is no call");
  } finally { globalThis.fetch = real; }
});

test("the analysis gives every unit of the syllabus, with figures only where something was answered", async () => {
  const find = Attempt.find, deckFind = Deck.find;
  Attempt.find = () => q([true, false, false].map(right => ({ topic: "Sets", right, certainty: 3, at: new Date() })).concat({ topic: "Poetry", right: true, certainty: 1, at: new Date() }));
  Deck.find = () => q([{ cards: [{ topic: "Sets", topicId: "jee-math-01" }] }]);
  try {
    const { t } = sessionFor({ exam: "JEE" }), r = await call("GET", "/api/analysis", { token: t });
    assert.equal(r.status, 200); assert.equal(r.body.units.length, 54); assert.equal(r.body.subjects.length, 3);
    assert.deepEqual([r.body.units[0].attempts, r.body.units[0].correct, r.body.units[0].confidentErrors, r.body.units[0].accuracy], [3, 1, 2, 0.333]);
    assert.equal(r.body.units[1].accuracy, null); assert.deepEqual(r.body.other.map(x => x.title), ["Poetry"]); assert.equal(r.body.weak[0].topic, "Sets, relations and functions");
  } finally { Attempt.find = find; Deck.find = deckFind; }
});

test("S3: deleting an account removes everything under its own prefix and nothing else", async () => {
  const bucket = new Set(["u1/a.pdf", "u1/b.pdf", "u1/deep/c.txt", "u10/keep.pdf", "u2/keep.pdf", "u1x/keep.pdf", "u1"]), sent = [];
  const client = { send: async cmd => { const n = cmd.constructor.name, i = cmd.input; sent.push(n);
    if (n === "ListObjectsV2Command") { const all = [...bucket].filter(k => k.startsWith(i.Prefix) && (!i.ContinuationToken || k > i.ContinuationToken)).sort(), page = all.slice(0, 2); // two keys a page; the token is the last key
      return { Contents: page.map(Key => ({ Key })), IsTruncated: all.length > 2, NextContinuationToken: page.at(-1) }; }
    if (n === "DeleteObjectsCommand") { i.Delete.Objects.forEach(o => bucket.delete(o.Key)); return {}; }
    throw new Error("unexpected " + n); } };
  assert.equal(await removeUnderPrefix(client, "b", "u1"), 0);
  assert.deepEqual([...bucket].sort(), ["u1", "u10/keep.pdf", "u1x/keep.pdf", "u2/keep.pdf"], "only keys under u1/ are gone; u10/, u1x/, u2/ and the bare key u1 remain");
  assert.ok(sent.filter(x => x === "ListObjectsV2Command").length >= 2, "a listing of several pages is followed to the end");
  for (const bad of ["", undefined, null, "a/b", "/"]) { const before = sent.length; await assert.rejects(() => removeUnderPrefix(client, "b", bad), /invalid user id/); assert.equal(sent.length, before, "an empty or odd id sends nothing to the store"); }
  assert.equal(bucket.size, 4);
  const errs = { send: async cmd => (cmd.constructor.name === "ListObjectsV2Command" ? { Contents: [{ Key: "u3/x" }] } : { Errors: [{ Key: "u3/x" }] }) }; await assert.rejects(() => removeUnderPrefix(errs, "b", "u3"), /1 stored file\(s\) could not be removed/, "keys the store could not remove are an error");
});

test("a duplicate registration, and a fault that carries an email address, log no address, only the kind, code and route", async () => {
  const email = "private.person@example.com", seenLog = [], was = { error: console.error, warn: console.warn, log: console.log }, create = User.create, find = User.findOne;
  for (const k of Object.keys(was)) console[k] = (...a) => seenLog.push(a.map(x => (typeof x === "string" ? x : JSON.stringify(x, Object.getOwnPropertyNames(Object(x))))).join(" "));
  try {
    const made = await call("POST", "/api/auth/register", { json: { accept: true, email, password: "river-lantern-47", name: "Private" } }); assert.equal(made.status, 200);
    User.findOne = () => q(null); User.create = async () => { throw Object.assign(new Error(`E11000 duplicate key error collection: focusflow.users index: email_1 dup key: { email: "${email}" }`), { name: "MongoServerError", code: 11000, keyValue: { email } }); };
    assert.equal((await call("POST", "/api/auth/register", { json: { accept: true, email, password: "river-lantern-47" } })).status, 409, "the repeat is told it cannot be used");
    User.findOne = () => { throw Object.assign(new Error(`E11000 dup key { email: "${email}" } for ${email}`), { name: "MongoServerError", code: 11000, keyValue: { email } }); };
    assert.equal((await call("POST", "/api/auth/login", { json: { email, password: "river-lantern-47" } })).status, 500);
  } finally { Object.assign(console, was); User.create = create; User.findOne = find; }
  const all = seenLog.join("\n"); assert.ok(!/private\.person|example\.com|keyValue|E11000/i.test(all), all);
  assert.match(all, /MongoServerError 11000 on \/api\/auth\/login/);
});

test("notes, reports and plan rebuilds are limited per user", async () => {
  const a = sessionFor(), b = sessionFor(), codes = [];
  for (let i = 0; i < 21; i++) codes.push((await call("POST", "/api/reflections", { token: a.t, json: { text: "A short note." } })).status);
  assert.deepEqual([codes[19], codes[20]], [200, 429], "the 21st note in an hour is refused");
  assert.equal((await call("POST", "/api/reflections", { token: b.t, json: { text: "A short note." } })).status, 200, "another person is not held back");
  const reports = []; for (let i = 0; i < 31; i++) reports.push((await call("POST", "/api/report", { token: a.t, json: { deck: hex(), i: 0, reason: "wrong" } })).status);
  assert.equal(reports[30], 429); assert.notEqual(reports[29], 429);
  const rebuilds = []; for (let i = 0; i < 31; i++) rebuilds.push((await call("POST", "/api/plan/rebuild", { token: a.t, json: { hoursPerDay: 99 } })).status);
  assert.equal(rebuilds[30], 429); assert.equal(rebuilds[0], 400);
});

test("deleting one user's upload leaves another user's answers, results and scores untouched", async () => {
  const A = sessionFor(), B = sessionFor(), mine = hex(), other = hex(), saved = [Deck.findOneAndDelete, Attempt.find, Attempt.deleteMany, Result.find, Result.deleteMany, Result.updateOne, Score.find, Score.deleteMany, Score.updateOne];
  const { saverFor } = await import("../intake/pipeline.js"), proto = Object.getPrototypeOf(saverFor(mongoose.connection)), realThread = proto.deleteThread; proto.deleteThread = async () => {};
  decks = [{ _id: mine, user: A.u.id, status: "ready" }, { _id: other, user: B.u.id, status: "ready", cards: [{ topic: "Kept" }] }];
  // Both users have the same attempt id and topic, and B even names A's deck: only the user in each filter keeps them apart.
  const rows = o => [A, B].map(x => ({ _id: `${x.u.id}-${o.kind || "row"}`, user: x.u.id, attempt: "p1", topic: "Entropy", ...o }));
  const store = { attempt: rows({ kind: "mixed", deck: mine, outcome: "correct", marks: 4 }), result: rows({}), score: rows({ rule: "GATE" }) }, before = JSON.stringify(Object.values(store).map(l => l[1]));
  const match = f => x => (f.user === undefined || String(x.user) === String(f.user)) && (!f._id || [f._id.$in || f._id].flat().includes(x._id));
  Deck.findOneAndDelete = f => { const d = decks.find(x => x._id === f._id && x.user === String(f.user)); decks = decks.filter(x => x !== d); return q(d ?? null); };
  for (const [name, M] of [["attempt", Attempt], ["result", Result], ["score", Score]]) {
    M.find = f => q(store[name].filter(match(f))); M.deleteMany = async f => { store[name] = store[name].filter(x => !match(f)(x)); };
    M.updateOne = async (f, u) => { for (const x of store[name].filter(match(f))) Object.assign(x, u.$set); };
  }
  try {
    assert.equal((await call("DELETE", `/api/decks/${mine}`, { token: B.t })).status, 404, "another user's upload");
    assert.equal((await call("DELETE", `/api/decks/${mine}`, { token: A.t })).status, 200);
    assert.deepEqual(Object.values(store).map(l => l.length), [1, 1, 1], "A's rows are gone");
    assert.equal(JSON.stringify(Object.values(store).map(l => l[0])), before, "B's rows are as they were");
  } finally { [Deck.findOneAndDelete, Attempt.find, Attempt.deleteMany, Result.find, Result.deleteMany, Result.updateOne, Score.find, Score.deleteMany, Score.updateOne] = saved; proto.deleteThread = realThread; }
});

test("deleting an account writes no account id to the log, when it succeeds and when a step fails", async () => {
  const { t, u } = sessionFor(); decks = [{ _id: hex(), user: u.id, fileKey: `${u.id}/a.pdf`, status: "ready" }]; reset();
  const { saverFor } = await import("../intake/pipeline.js"), proto = Object.getPrototypeOf(saverFor(mongoose.connection)), realThread = proto.deleteThread;
  const was = { ...storage }, names = ["log", "info", "warn", "error", "debug"], real = names.map(n => console[n]), said = []; let refuse = true;
  proto.deleteThread = async () => { throw new Error(`thread of ${u.id} not removed`); };
  storage.client = { send: async () => { if (refuse) throw new Error(`AccessDenied for ${u.id}/`); return {}; } }; storage.bucket = "b";
  names.forEach(n => { console[n] = (...a) => said.push(a.map(String).join(" ")); });
  try {
    assert.equal((await call("DELETE", "/api/me", { token: t })).status, 502);
    refuse = false; assert.equal((await call("DELETE", "/api/me", { token: t })).status, 200);
  } finally { names.forEach((n, k) => { console[n] = real[k]; }); Object.assign(storage, was); proto.deleteThread = realThread; }
  assert.ok(said.some(line => /stored files not removed/.test(line)) && said.some(line => /checkpoints not removed/.test(line)), "both failures were logged");
  assert.deepEqual(said.filter(line => line.includes(u.id)), []);
});

test("refiling an upload: owner only, the app's header, only unfiled cards are sent, and a failure is reported", async () => {
  const { t, u } = sessionFor({ exam: "GATE" }), other = sessionFor(), id = hex(), real = globalThis.fetch, find = Deck.findOne; let sent, fail = false;
  const cards = [{ _id: "c1", topic: "a", q: "1?", topicId: "gate-cs-01" }, { _id: "c2", topic: "b", q: "2?" }, { _id: "c3", topic: "c", q: "3?", topicId: "jee-math-01" }];
  cards.id = x => cards.find(c => c._id === x);
  Deck.findOne = f => q(f._id === id && String(f.user) === u.id ? { _id: id, cards, save: async () => {} } : null);
  globalThis.fetch = async (url, opt) => { if (!String(url).endsWith("/tag")) return real(url, opt); sent = JSON.parse(opt.body);
    return new Response(JSON.stringify(fail ? { detail: "The topic tagger failed." } : { tags: sent.cards.map((_, i) => ({ card: i, topicId: "gate-cs-02" })) }), { status: fail ? 503 : 200, headers: { "content-type": "application/json" } }); };
  try {
    assert.equal((await call("POST", `/api/decks/${id}/refile`, { token: other.t })).status, 404);
    assert.equal((await call("POST", `/api/decks/${id}/refile`, { headers: withCookie(t) })).status, 403);
    fail = true; const no = await call("POST", `/api/decks/${id}/refile`, { token: t }); assert.equal(no.status, 503); assert.ok(no.body.error); assert.equal(cards[1].topicId, undefined);
    fail = false; const ok = await call("POST", `/api/decks/${id}/refile`, { headers: withCookie(t, APP) }); assert.deepEqual(ok.body, { filed: 2, unfiled: 0 });
    assert.deepEqual(sent.cards.map(c => c.q), ["2?", "3?"], "the card already under this syllabus is not sent"); assert.deepEqual(cards.map(c => c.topicId), ["gate-cs-01", "gate-cs-02", "gate-cs-02"]);
    sent = null; assert.deepEqual((await call("POST", `/api/decks/${id}/refile`, { token: t })).body, { filed: 0, unfiled: 0 }); assert.equal(sent, null, "nothing left to ask about");
  } finally { globalThis.fetch = real; Deck.findOne = find; }
});

// An upload of 200 cards by a GATE learner, with a stand-in tagger that refuses more than 80. fails(n) makes the nth call throw.
async function bigUpload(fails, run) {
  const real = globalThis.fetch, sent = [], reply = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
  const cards = Array.from({ length: 200 }, (_, k) => ({ topic: "Sets", q: `${k}?`, a: "b" }));
  globalThis.fetch = async (url, o) => {
    if (String(url).includes("/summarise")) return reply({ summary: "s", outline: [], mcqs: [], cards, covered: 300, total: 300 });
    if (!String(url).endsWith("/tag")) return real(url, o);
    const body = JSON.parse(o.body); sent.push(body.cards.length); if (fails(sent.length)) throw new Error("stand-in failure");
    return body.cards.length > 80 ? reply({ detail: "too many" }, 422) : reply(all(body));
  };
  try {
    const { t } = sessionFor({ exam: "GATE" }); decks = []; const fd = new FormData(); fd.append("file", new Blob(["x".repeat(300)]), "n.txt");
    assert.equal((await call("POST", "/api/upload", { token: t, body: fd })).status, 202); await new Promise(r => setTimeout(r, 500));
    run(decks[0], sent);
  } finally { globalThis.fetch = real; }
}

test("an upload of 200 cards is filed in three calls", () => bigUpload(() => false, (d, sent) => {
  assert.deepEqual(sent, [80, 80, 40]); assert.deepEqual([d.status, d.cards.filter(c => c.topicId).length, d.refile], ["ready", 200, false]);
}));

test("a batch that fails keeps the earlier ones, flags the upload for a refile and does not fail it", () => bigUpload(n => n === 2, (d, sent) => {
  assert.deepEqual(sent, [80, 80]); assert.deepEqual([d.status, d.cards.filter(c => c.topicId).length, d.refile], ["ready", 80, true]); assert.ok(d.cards[79].topicId);
}));

test("a change of exam that changes the syllabus asks for a refile; other changes do not", async () => {
  const { t } = sessionFor({ exam: "University semester" }), patch = async json => (await call("PATCH", "/api/me", { token: t, json })).body.refile;
  assert.equal(await patch({ exam: "GATE" }), true); assert.equal(await patch({ exam: "GATE" }), false);
  assert.equal(await patch({ language: "Hindi" }), false); assert.equal(await patch({ exam: "NEET" }), false, "no syllabus file");
});

// A GATE learner with one upload of n unfiled cards, and a stand-in tagger that refuses more than 80, as the real one does. tags(body) says what it answers.
async function unfiled(n, tags, run) {
  const { t, u } = sessionFor({ exam: "GATE" }), id = hex(), real = globalThis.fetch, find = Deck.findOne, sent = [];
  const cards = Array.from({ length: n }, (_, k) => ({ _id: `c${k}`, topic: "a", q: `${k}?` })); cards.id = x => cards.find(c => c._id === x);
  const deck = { _id: id, cards, save: async () => {} }; Deck.findOne = f => q(f._id === id && String(f.user) === u.id ? deck : null);
  globalThis.fetch = async (url, opt) => { if (!String(url).endsWith("/tag")) return real(url, opt); const body = JSON.parse(opt.body); sent.push(body); await new Promise(r => setTimeout(r, 50));
    return new Response(JSON.stringify(body.cards.length > 80 ? { detail: "too many" } : tags(body)), { status: body.cards.length > 80 ? 422 : 200, headers: { "content-type": "application/json" } }); };
  try { await run({ post: () => call("POST", `/api/decks/${id}/refile`, { token: t }), deck, sent, filed: () => cards.filter(c => c.topicId).length }); } finally { globalThis.fetch = real; Deck.findOne = find; }
}
const all = body => ({ tags: body.cards.map((_, card) => ({ card, topicId: "gate-cs-02" })) });

test("200 cards are filed in three calls, and two requests at once make one of them", () => unfiled(200, all, async ({ post, deck, sent, filed }) => {
  const both = await Promise.all([post(), post()]); assert.deepEqual(both.map(x => x.status).sort(), [200, 409]);
  assert.deepEqual(both.find(x => x.status === 200).body, { filed: 200, unfiled: 0 }); assert.deepEqual(sent.map(b => b.cards.length), [80, 80, 40]); assert.deepEqual([filed(), deck.refile], [200, false]);
}));

test("when the model fails after local filing, those cards are saved, the answer says partial and the upload stays flagged", () => unfiled(100, b => ({ tags: [{ card: 0, topicId: "gate-cs-02" }], ...(!b.localOnly && { partial: true }) }), async ({ post, deck, sent, filed }) => {
  assert.deepEqual((await post()).body, { filed: 2, unfiled: 98, partial: true }); assert.deepEqual([filed(), deck.refile], [2, true]); assert.deepEqual(sent.map(b => !!b.localOnly), [false, true]);
}));

test("with the allowance used up, cards are still filed locally and no model step is asked for", () => unfiled(100, all, async ({ post, sent }) => {
  for (const u of users.values()) counters.spend(keyOfPerson(u.email), 1000);
  try { assert.deepEqual((await post()).body, { filed: 100, unfiled: 0 }); assert.deepEqual(sent.map(b => b.localOnly), [true, true]); } finally { counters.rows.clear(); }
}));

test("the profile is the caller's own, whatever id is sent", async () => {
  const mine = sessionFor({ planStart: "2026-12-01" }), other = sessionFor({ planStart: "2026-11-01" });
  assert.equal((await call("GET", "/api/me")).status, 401);
  const r = await call("GET", `/api/me?id=${other.u.id}&uid=${other.u.id}`, { token: mine.t }); assert.equal(r.status, 200); assert.equal(r.body.user.email, mine.u.email); assert.equal(r.body.user.planStart, "2026-12-01");
});
test("the start of the plan cannot be sent, and moves only when the last exam is over", async () => {
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), start = day(-40);
  const a = sessionFor({ planStart: start, examDate: new Date(day(20) + "T00:00:00Z") }); await call("PATCH", "/api/me", { token: a.t, json: { examDate: day(30), planStart: "2020-01-01" } }); assert.equal(a.u.planStart, start, "an exam that moves keeps the start");
  const b = sessionFor({ planStart: start, examDate: new Date(day(-5) + "T00:00:00Z") }); await call("PATCH", "/api/me", { token: b.t, json: { examDate: day(60) } }); assert.ok(b.u.planStart >= day(-1), "the next exam starts a new road");
});

// ---- A topic is the learner's own text, so it is never the key of a plain object.
const RESERVED = ["__proto__", "constructor", "prototype"];
test("a topic named __proto__ changes nothing on Object.prototype, and the app still works", async () => {
  const { t } = sessionFor(), clean = Object.getOwnPropertyNames(Object.prototype).sort(), at = new Date(), saved = { results: Result.find, attempts: Attempt.find };
  const same = () => { const now = Object.getOwnPropertyNames(Object.prototype).sort(), extra = now.filter(k => !clean.includes(k)); extra.forEach(k => { delete Object.prototype[k]; }); return assert.deepEqual(extra, [], "added to Object.prototype"); };
  try {
    // Rows with such a topic may have been stored before the names were refused.
    Result.find = () => q([...RESERVED, "Optics"].map(topic => ({ topic, correct: 1, total: 2, confidentWrong: 1, at }))); Attempt.find = () => q([...RESERVED, "Optics"].map(topic => ({ topic, certainty: 3, right: false, errorType: "slip", at })));
    const p = await call("GET", "/api/progress", { token: t }); same(); assert.equal(p.status, 200); assert.deepEqual(p.body.map(x => [x.topic, x.correct, x.total, x.confidentWrong]).sort(), [...RESERVED, "Optics"].map(x => [x, 1, 2, 1]).sort());
    const c = await call("GET", "/api/calibration", { token: t }); same(); assert.equal(c.status, 200); assert.deepEqual(c.body[2], { level: 3, n: 4, right: 0 });
  } finally { Result.find = saved.results; Attempt.find = saved.attempts; }
  reset(); const names = [...RESERVED, " __proto__ ", "Optics"];
  const r = await call("POST", "/api/results", { token: t, json: { attempt: "proto-1", topics: names.map(topic => ({ topic, total: 5, correct: 5 })), answers: names.map(topic => ({ topic, right: true, level: 1, kind: "recall" })) } }); same(); assert.equal(r.status, 200);
  for (const n of ["Result.insertMany", "Attempt.insertMany"]) assert.deepEqual(seen(n)[0].args[0].map(x => x.topic), ["Optics"], n);
  for (const key of RESERVED) assert.equal((await call("PUT", "/api/plan/ratings", { token: t, headers: { "content-type": "application/json" }, body: `{"ratings":{"${key}":3}}` })).status, 400, key);
  same(); assert.equal((await call("GET", "/api/progress", { token: t })).status, 200);
});
