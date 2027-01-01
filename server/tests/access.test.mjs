// Who may call what. (a) Every /api route found in the Express router refuses a caller with no credentials, except a short public list; a new route
// without a guard fails here. (b) A route that takes a deck or card id refuses another user's id and leaves the owner's data as it was.
// (c) Study-room connections need a valid token, and only a member of a room can write to it. Stand-in models, so no database is needed.
process.env.FOCUSFLOW_TEST = "1"; process.env.NODE_ENV = "production"; process.env.JWT_SECRET = "test-secret-".repeat(4); process.env.AGENTS_TOKEN = "test-agents-token-12345"; process.env.AGENTS_URL = "http://127.0.0.1:9";
delete process.env.CORS_ORIGIN; delete process.env.S3_BUCKET; delete process.env.PWNED_CHECK; delete process.env.GOOGLE_CLIENT_ID;
process.env.UPLOAD_DIR = new URL("../.test-uploads-access", import.meta.url).pathname;
import crypto from "node:crypto"; import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import jwt from "jsonwebtoken"; import mongoose from "mongoose"; import fs from "node:fs/promises";
import { io as connect } from "socket.io-client";

const { app, server, io, known, User, Deck, Material, ChunkNote, AgentCall, Report, Result, Attempt, Score, Paper, CardCheck, Mistake, Study } = await import("../index.js");
Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
const SECRET = process.env.JWT_SECRET, hex = () => new mongoose.Types.ObjectId().toHexString();

const q = v => { const o = { select: () => o, lean: () => o, sort: () => o, then: (a, b) => Promise.resolve(v).then(a, b) }; return o; };
const users = new Map(), writes = [];
const makeUser = () => { const id = hex(), u = { _id: id, id, email: `u${id.slice(-6)}@example.com`, tokenVersion: 0, name: "Student" }; users.set(id, u); return u; };
User.findById = id => q(users.get(String(id)) ?? null);

// Decks and their text are held in memory, and a query is answered only for the user it names, as the database would.
let decks = [], materials = [];
const same = (a, b) => String(a) === String(b);
const makeDeck = (user, o = {}) => { const _id = hex(), cards = [{ _id: hex(), due: new Date("2030-01-01"), interval: 1 }];
  const d = { _id, id: _id, user, status: "ready", title: "Notes", cards: Object.assign(cards, { id: i => cards.find(c => same(c._id, i)) ?? null }), mcqs: [{ q: "What is a mole?" }], save: async () => { writes.push("Deck.save"); }, ...o }; decks.push(d); return d; };
const matches = (d, f) => same(d._id, f._id) && same(d.user, f.user);
Deck.findOne = f => q(decks.find(d => matches(d, f)) ?? null);
Deck.find = () => q([]); Mistake.countDocuments = async () => 0;
Deck.findOneAndDelete = f => { const d = decks.find(x => matches(x, f)); if (d) { writes.push("Deck.delete"); decks = decks.filter(x => x !== d); } return q(d ?? null); };
Deck.updateOne = async (f, upd) => { const d = decks.find(x => matches(x, f)); if (d) { writes.push("Deck.updateOne"); d.touched = upd; } return {}; };
Material.findOne = f => q(materials.find(m => same(m.user, f.user) && same(m.deck, f.deck)) ?? null);
Result.exists = async () => null; Attempt.countDocuments = Result.countDocuments = async () => 0; Result.insertMany = async () => {}; Attempt.insertMany = async () => {}; Result.createIndexes = async () => {}; Score.updateOne = async () => {}; Score.exists = async () => null; Result.find = () => q([]); Attempt.find = () => q([]); Result.aggregate = async () => [];
Paper.findOne = f => q(papers.find(x => same(x.user, f.user) && x.attempt === f.attempt) ?? null); Paper.updateOne = async () => { writes.push("Paper.updateOne"); }; Paper.updateMany = async () => ({}); const papers = [];
for (const M of [Report, Material, ChunkNote, AgentCall, Result, Attempt, Paper, CardCheck, Mistake, Study]) M.deleteMany = async () => ({}); AgentCall.updateMany = async () => ({});
for (const M of [Attempt, Study, Paper, CardCheck]) M.exists = async () => null; for (const M of [Attempt, Result, Score, Study, Paper, CardCheck]) M.distinct = async () => []; // no session was begun today
AgentCall.find = () => q([]); Report.create = async () => { writes.push("Report.create"); }; Report.countDocuments = async () => 0;

let base; before(async () => { await new Promise(r => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(async () => { io.close(); await new Promise(r => server.close(r)); await fs.rm(process.env.UPLOAD_DIR, { recursive: true, force: true }); });

const sign = (u, opts = { expiresIn: "7d" }) => jwt.sign({ uid: u.id, v: 0 }, SECRET, { algorithm: "HS256", ...opts });
const call = async (method, path, { json, token } = {}) => {
  const r = await fetch(base + path, { method, headers: { ...(json !== undefined && { "content-type": "application/json" }), ...(token && { authorization: "Bearer " + token }) }, body: json !== undefined ? JSON.stringify(json) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
};

// ---- (a) every route
const PUBLIC = new Set(["POST /api/auth/register", "POST /api/auth/login", "POST /api/auth/google", "POST /api/auth/logout", "GET /api/auth/exams", "GET /api/health"]);
const routes = () => app._router.stack.filter(l => l.route && String(l.route.path).startsWith("/api")).flatMap(l => Object.keys(l.route.methods).map(m => ({ method: m.toUpperCase(), path: l.route.path })));

test("every /api route is found, and each one refuses a caller with no credentials unless it is public", async () => {
  const all = routes(), source = (await fs.readFile(new URL("../index.js", import.meta.url), "utf8")).match(/^app\.(get|post|put|patch|delete)\("\/api/gm).length;
  assert.equal(all.length, source, "the router and the source disagree on how many /api routes there are, so a route was not read");
  for (const p of PUBLIC) assert.ok(all.some(r => `${r.method} ${r.path}` === p), `the public list names ${p}, which is not a route`);
  const open = [];
  for (const { method, path } of all) {
    if (PUBLIC.has(`${method} ${path}`)) continue;
    const url = path.replace(/:id/g, hex()).replace(/:n/g, "1").replace(/:\w+/g, "x");
    const r = await call(method, url, method === "GET" || method === "DELETE" ? {} : { json: {} });
    if (r.status !== 401) open.push(`${method} ${path} answered ${r.status}`);
  }
  assert.deepEqual(open, [], "these routes answered a caller with no credentials");
});

test("a token that is wrong, expired or signed with another key is refused on a guarded route", async () => {
  const u = makeUser();
  for (const t of [jwt.sign({ uid: u.id, v: 0 }, "another-key-".repeat(4)), sign(u, { expiresIn: -10 }), jwt.sign({ uid: u.id, v: 5 }, SECRET), "junk"])
    assert.equal((await call("GET", "/api/decks", { token: t })).status, 401);
  assert.equal((await call("GET", "/api/decks", { token: sign(u) })).status, 200, "a good token is accepted");
});

// ---- (b) ownership
test("user B cannot read, change or delete user A's deck, card, page or question, and A's data stays as it was", async () => {
  const A = makeUser(), B = makeUser(), tb = sign(B), ta = sign(A);
  decks = []; materials = []; writes.length = 0;
  const deck = makeDeck(A.id); materials.push({ user: A.id, deck: deck.id, unit: "page", pages: [{ n: 1, text: "A's private page" }] });
  const card = deck.cards[0]._id, snapshot = () => JSON.stringify({ decks: decks.map(({ save, ...d }) => d), materials });
  const before = snapshot();
  const attempts = [
    ["DELETE", `/api/decks/${deck.id}`], ["GET", `/api/decks/${deck.id}/gaps`], ["GET", `/api/decks/${deck.id}/calls`], ["GET", `/api/decks/${deck.id}/steps`], ["GET", `/api/decks/${deck.id}/pages/1`],
    ["POST", `/api/decks/${deck.id}/retry`, {}], ["POST", `/api/decks/${deck.id}/process`, { chapters: [0] }], ["POST", `/api/decks/${deck.id}/every`, { every: true }],
    ["GET", `/api/decks/${deck.id}/check`], ["PUT", `/api/decks/${deck.id}/check`, { page: 1, text: "x" }], ["POST", `/api/decks/${deck.id}/check`, {}], ["GET", `/api/decks/${deck.id}/pages/1/picture`],
    ["POST", "/api/review", { deck: deck.id, card, grade: 2 }], ["POST", "/api/report", { deck: deck.id, i: 0, reason: "wrong" }],
  ];
  for (const [method, path, json] of attempts) {
    const r = await call(method, path, { token: tb, json }); assert.ok([403, 404].includes(r.status), `${method} ${path} answered ${r.status} to another user`);
    assert.ok(!JSON.stringify(r.body ?? "").includes("private page"), `${method} ${path} showed A's text`);
  }
  const seen = await call("POST", "/api/results", { token: tb, json: { attempt: "b-1", topics: [{ topic: "K", correct: 1, total: 2 }], answers: [], seen: [{ deck: deck.id, i: 0 }] } });
  assert.ok(seen.status < 500, "the results route did not fail");
  assert.equal(snapshot(), before, "A's deck, cards and text are unchanged");
  assert.deepEqual(writes, [], "nothing was written to A's deck");
  // the same requests from the owner reach the data, so the refusals above are not just a broken route
  assert.equal((await call("GET", `/api/decks/${deck.id}/pages/1`, { token: ta })).body?.text, "A's private page");
  assert.equal((await call("GET", `/api/decks/${deck.id}/gaps`, { token: ta })).status, 200);
  assert.equal((await call("POST", "/api/review", { token: ta, json: { deck: deck.id, card, grade: 2 } })).status, 200); assert.ok(writes.includes("Deck.save"));
  assert.equal((await call("DELETE", `/api/decks/${deck.id}`, { token: ta })).status, 200);
});

// ---- (c) study rooms
const open = token => new Promise((res, rej) => { const s = connect(base, { transports: ["websocket"], reconnection: false, forceNew: true, ...(token !== undefined && { auth: { token } }) }); s.on("connect", () => res(s)); s.on("connect_error", e => { s.close(); rej(e); }); });
const wait = ms => new Promise(r => setTimeout(r, ms));

test("a connection with no token, a bad token or an expired token is refused", async () => {
  const u = makeUser();
  for (const [name, t] of [["none", undefined], ["empty", ""], ["junk", "junk"], ["expired", sign(u, { expiresIn: -10 })], ["wrong key", jwt.sign({ uid: u.id, v: 0 }, "another-key-".repeat(4))]])
    await assert.rejects(open(t), /auth/, name);
  const ok = await open(sign(u)); assert.ok(ok.connected); ok.close();
});

const makeRoom = async (u, name) => (await call("POST", "/api/rooms", { json: { name }, token: sign(u) })).body;
const outcome = (s, ticket) => new Promise(res => { s.once("room:state", () => res("joined")); s.once("room:refused", () => res("refused")); s.emit("room:join", ticket); });

test("only a member of a room can write to it", async () => {
  const M = makeUser(), N = makeUser(), { code, ticket } = await makeRoom(M, "Chemistry"), heard = [];
  const member = await open(sign(M)), outsider = await open(sign(N));
  member.on("room:message", m => heard.push(m.text)); assert.equal(await outcome(member, ticket), "joined");
  outsider.emit("room:message", code, "from outside"); outsider.emit("room:timer", code, 5); outsider.emit("room:progress", code, { done: 1 }); await wait(300);
  assert.deepEqual(heard, [], "a non-member's message reached the room");
  member.emit("room:message", code, "from inside"); await wait(300); assert.deepEqual(heard, ["from inside"], "a member's message is delivered");
  member.close(); outsider.close();
});

test("a malformed payload in any room event is dropped, and the server and the socket stay usable", async () => {
  const u = makeUser(), { code, ticket } = await makeRoom(u, "Physics"), s = await open(sign(u)), heard = []; s.on("room:message", m => heard.push(m.text));
  assert.equal(await outcome(s, ticket), "joined");
  const bad = [null, 7, -1, true, [], [[null]], {}, { toString: null }, { toString: null, valueOf: null }, "x".repeat(3_000)];
  for (const b of bad) {
    for (const e of ["room:join", "room:leave", "room:progress", "room:message", "room:timer"]) { s.emit(e, b); s.emit(e, b, b); s.emit(e); }
    s.emit("room:progress", code, b); s.emit("room:progress", code, { done: b, total: b }); s.emit("room:message", code, b); s.emit("room:timer", code, b);
  }
  await wait(300); assert.ok(s.connected, "the socket is still connected"); assert.deepEqual(heard, [], "nothing malformed reached the room");
  const state = new Promise(r => s.once("room:state", r)); s.emit("room:progress", code, { done: 2, total: 5 });
  const [me] = (await state).members; assert.deepEqual([me.done, me.total], [2, 5], "the same socket still works");
  assert.equal((await call("GET", "/api/health")).status, 200, "the server still answers"); s.close();
});

test("an error inside a socket handler is logged with the socket's id and drops only that event", async () => {
  const u = makeUser(), { code, ticket } = await makeRoom(u), s = await open(sign(u)), lines = [], error = console.error, joined = known.joined;
  console.error = (...a) => lines.push(a.join(" ")); known.joined = () => { throw new TypeError("private words"); };
  try { s.emit("room:join", ticket); await wait(200); } finally { console.error = error; known.joined = joined; }
  assert.equal(lines.length, 1); assert.ok(lines[0].includes(s.id) && lines[0].includes("room:join") && lines[0].includes("TypeError"), lines[0]); assert.ok(!lines[0].includes("private words"), "the message of the error is not logged");
  s.emit("room:leave", code); await wait(50); assert.ok(s.connected); assert.equal(await outcome(s, ticket), "joined"); s.close();
});

test("the registry is told when a room fills and when it empties", async () => {
  const U = makeUser(), { code, ticket } = await makeRoom(U), s = await open(sign(U));
  assert.equal(typeof known.get(code).emptySince, "number", "empty since it was made");
  assert.equal(await outcome(s, ticket), "joined"); assert.equal(known.get(code).emptySince, null);
  s.close(); await wait(300); assert.equal(typeof known.get(code).emptySince, "number", "emptied by the disconnect");
});

test("a room is made with a random code, and a name is only a label", async () => {
  const U = makeUser(), a = await makeRoom(U, "Same name"), b = await makeRoom(U, "Same name");
  for (const r of [a, b]) assert.match(r.code, /^[A-HJKMNP-Z2-9]{10}$/, "at least 8 characters, none of 0 O 1 I L");
  assert.notEqual(a.code, b.code); assert.equal(a.name, "Same name");
  assert.equal((await call("POST", "/api/rooms/join", { json: { code: "Same name" }, token: sign(U) })).status, 404, "the name is not the key");
});

test("two rooms cannot get the same code", async () => {
  const U = makeUser(), real = crypto.randomInt; let n = 0; crypto.randomInt = () => (n++ < 20 ? 0 : 1);
  try { const a = await makeRoom(U), b = await makeRoom(U); assert.equal(a.code, "AAAAAAAAAA"); assert.equal(b.code, "BBBBBBBBBB", "the clash was drawn again"); } finally { crypto.randomInt = real; }
});

test("the right code joins; a wrong code, an unknown room and a full room give the same answer", async () => {
  const A = makeUser(), B = makeUser(), { code } = await makeRoom(A), tb = sign(B);
  const ok = await call("POST", "/api/rooms/join", { json: { code: code.toLowerCase() }, token: tb }); assert.equal(ok.status, 200); assert.ok(ok.body.ticket);
  const bad = [];
  for (const c of ["ZZZZZZZZZZ", code.slice(0, 9), "", null, { $ne: 1 }, "0OIL".repeat(3)]) bad.push(await call("POST", "/api/rooms/join", { json: { code: c }, token: tb }));
  assert.ok(bad.every(r => r.status === 404 && r.body.error === bad[0].body.error), "one identical answer");
  const s = await open(sign(A)); assert.equal(await outcome(s, (await call("POST", "/api/rooms/join", { json: { code }, token: sign(A) })).body.ticket), "joined"); s.close();
});

test("joining is rate-limited per user", async () => {
  const U = makeUser(), t = sign(U), got = []; for (let i = 0; i < 22; i++) got.push((await call("POST", "/api/rooms/join", { json: { code: "ZZZZZZZZZZ" }, token: t })).status);
  assert.deepEqual([...new Set(got.slice(0, 20))], [404]); assert.equal(got[21], 429);
});

test("a ticket is for one user and one minute, and is not a sign-in; a sign-in is not a ticket", async () => {
  const A = makeUser(), B = makeUser(), { code, ticket } = await makeRoom(A), tb = sign(B);
  const mine = (u, o = {}) => jwt.sign({ uid: u.id, room: code }, SECRET, { algorithm: "HS256", audience: "focusflow-room", expiresIn: 60, ...o });
  const sb = await open(tb); assert.equal(await outcome(sb, ticket), "refused", "another user's ticket"); assert.equal(await outcome(sb, mine(A, { expiresIn: -5 })), "refused", "an expired ticket");
  assert.equal(await outcome(sb, sign(B)), "refused", "a sign-in token as a ticket"); assert.equal(await outcome(sb, mine(B, { audience: "other" })), "refused", "a ticket for another audience");
  assert.equal(await outcome(sb, mine(B, { expiresIn: 60 }).replace(/.$/, c => (c === "a" ? "b" : "a"))), "refused", "a tampered ticket"); sb.close();
  assert.equal((await call("GET", "/api/decks", { token: ticket })).status, 401, "a ticket does not sign in an API call");
  await assert.rejects(open(ticket), /auth/, "a ticket does not open a connection");
});

// Last, because it uses up this address's allowance for the hour.
test("making rooms is rate-limited per address, whatever the account", async () => {
  let made = 0, last;
  while (made <= 100) { const t = sign(makeUser()); for (let i = 0; i < 10; i++) { last = await call("POST", "/api/rooms", { json: {}, token: t }); if (last.status !== 200) break; made++; } if (last.status !== 200) break; }
  assert.equal(last.status, 429); assert.ok(made > 50 && made <= 100, `${made} rooms were made`);
  assert.equal((await call("POST", "/api/rooms", { json: {}, token: sign(makeUser()) })).status, 429, "a fresh account on the same address");
});
