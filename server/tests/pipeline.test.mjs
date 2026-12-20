// The upload steps as a graph, with checkpoints in a temporary MongoDB. The agents service is a stand-in, so no model is called.
import test, { before, after, beforeEach } from "node:test"; import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process"; import { mkdtemp, rm } from "node:fs/promises"; import { tmpdir } from "node:os"; import { join } from "node:path";

const skip = spawnSync("mongod", ["--version"]).status === 0 ? false : "mongod is not installed", PORT = 27900 + (process.pid % 500);
let app, mongoose, mongod, dbDir, uploads, real, base, calls = [], fail = {}, n = 0;
const pages = Array.from({ length: 200 }, (_, i) => ({ n: i + 1, text: `Page ${i + 1} explains one idea in thermodynamics. `.repeat(55), route: "local" })); // five groups
const firstPage = text => +text.match(/\[Page (\d+)\]/)[1];
before(async () => {
  if (skip) return;
  dbDir = await mkdtemp(join(tmpdir(), "ff-graph-db-")); uploads = await mkdtemp(join(tmpdir(), "ff-graph-up-"));
  mongod = spawn("mongod", ["--dbpath", dbDir, "--port", String(PORT), "--bind_ip", "127.0.0.1", "--quiet"], { stdio: "ignore" });
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4), UPLOAD_DIR: uploads, S3_BUCKET: "", AGENTS_URL: "http://127.0.0.1:8001" });
  app = await import("../index.js"); mongoose = (await import("mongoose")).default;
  await mongoose.connect(`mongodb://127.0.0.1:${PORT}/graph`, { serverSelectionTimeoutMS: 20000 });
  await Promise.all(Object.values(mongoose.models).map(m => m.init().catch(() => {})));
  real = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    const u = new URL(url); if (u.port !== "8001") return real(url, o);
    if (u.pathname.startsWith("/jobs")) return new Response(JSON.stringify({ status: "running" }));
    const reply = b => new Response(JSON.stringify(b), { headers: { "x-agent-call": JSON.stringify({ calls: 1, retries: 0, model: "main" }) } }), body = u.pathname === "/extract" ? null : JSON.parse(o.body), from = body?.text ? firstPage(body.text) : 0;
    calls.push(u.pathname + (from ? ` ${from}` : ""));
    const how = fail[from] || fail[u.pathname];
    if (how === "day") return new Response(JSON.stringify({ detail: "used up" }), { status: 429, headers: { "x-agent-limit": "gemini-day", "x-agent-call": JSON.stringify({ calls: 1, limit: "gemini-day", attempts: [{ seconds: 0.2, outcome: "429", model: "main" }] }) } });
    if (how === "timeout") { delete fail[from]; return new Response(JSON.stringify({ detail: "The model failed." }), { status: 504, headers: { "x-agent-call": JSON.stringify({ calls: 1, attempts: [{ seconds: 90, outcome: "timeout", model: "main" }] }) } }); } // once: the next ask for the same page succeeds
    if (how) return new Response(JSON.stringify({ detail: "no" }), { status: how });
    if (u.pathname === "/extract") return reply({ unit: "page", pages, of: pages.length, routes: { local: pages.length }, failed: 0 });
    if (u.pathname === "/summarise") return reply({ summary: `s${from}`, outline: [], mcqs: [{ topic: "Heat", q: `m${from}?`, options: ["a", "b", "c", "d"], answer: 0 }], cards: [{ topic: "Heat", q: `c${from}?`, a: "b" }], covered: 1, total: 1 });
    if (u.pathname === "/check") return reply({ mcqs: body.mcqs, solver: { checked: body.mcqs.length, dropped: 0 } });
    return reply({});
  };
  await new Promise(r => app.server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${app.server.address().port}/api`;
});
after(async () => {
  if (skip) return;
  globalThis.fetch = real; await new Promise(r => app.server.close(r)); await mongoose.disconnect();
  await new Promise(done => { mongod.once("exit", done); mongod.kill("SIGTERM"); });
  await rm(dbDir, { recursive: true, force: true }); await rm(uploads, { recursive: true, force: true });
});
beforeEach(() => { calls = []; fail = {}; });

const person = async () => { const u = await app.User.create({ email: `graph${++n}@example.com`, exam: "Other", timezone: "Asia/Kolkata" }); return { u, token: app.issue({ cookie() {} }, u).token }; };
const call = async (who, method, path, body) => { const r = await real(base + path, { method, headers: { authorization: "Bearer " + who.token, "x-requested-with": "focusflow" }, body }); return { s: r.status, d: await r.json().catch(() => null) }; };
const ended = async id => { for (let i = 0; i < 300; i++) { const d = await app.Deck.findById(id).lean(); if (d.status !== "stored" && !app.running.has(String(id))) return d; await new Promise(r => setTimeout(r, 25)); } throw new Error("still running"); };
const upload = async who => { const fd = new FormData(); fd.append("file", new Blob(["%PDF-1.7 " + ++n]), "long.pdf"); const r = await call(who, "POST", "/upload", fd); assert.equal(r.s, 202, JSON.stringify(r.d)); return ended(r.d.id); };
const again = async (who, id) => { calls = []; const r = await call(who, "POST", `/decks/${id}/retry`); assert.equal(r.s, 202, JSON.stringify(r.d)); return ended(id); };
const groups = () => calls.filter(c => c.startsWith("/summarise"));
const starts = async who => { const d = await upload(who), g = groups().map(c => +c.split(" ")[1]); assert.equal(g.length, 5); await app.Deck.deleteOne({ _id: d._id }); await app.ChunkNote.deleteMany({}); await app.AgentCall.deleteMany({}); calls = []; return g; };

test("stopped at group 3 of 5, the work goes on from group 3 and repeats nothing", { skip }, async () => {
  const who = await person(), from = await starts(who);
  fail = { [from[2]]: "day" }; let deck = await upload(who);
  assert.deepEqual(groups().map(c => +c.split(" ")[1]), from.slice(0, 3)); assert.equal(deck.progress.done, 2); assert.equal(deck.cards.length, 2);
  let s = (await call(who, "GET", `/decks/${deck._id}/steps`)).d;
  assert.deepEqual(s.groups.map(g => g.done), [true, true, false, false, false]); assert.deepEqual(s.steps.filter(x => x.done).map(x => x.step), ["extract", "group"]);
  fail = {}; deck = await again(who, deck._id);
  assert.deepEqual(calls, [...from.slice(2).map(f => `/summarise ${f}`), "/check"]); // no second reading of the file, no second writing of groups 1 and 2
  assert.equal(deck.progress.done, 5); assert.equal(deck.cards.length, 5); assert.equal(deck.mcqs.length, 5); assert.equal(deck.summary, from.map(f => `s${f}`).join("\n\n"));
  s = (await call(who, "GET", `/decks/${deck._id}/steps`)).d; assert.ok(s.steps.every(x => x.done)); assert.equal(s.steps.length, 6);
});

test("a fault in the database at group 3 is resumed from group 3 as well", { skip }, async () => {
  const who = await person(), from = await starts(who), update = app.ChunkNote.updateOne; let writes = 0;
  app.ChunkNote.updateOne = function (...a) { if (++writes === 3) throw new Error("the process stopped here"); return update.apply(this, a); };
  let deck; try { deck = await upload(who); } finally { app.ChunkNote.updateOne = update; }
  assert.equal(deck.status, "failed"); deck = await again(who, deck._id);
  assert.ok(!calls.some(c => c === "/extract" || c === `/summarise ${from[0]}` || c === `/summarise ${from[1]}`)); assert.equal(deck.status, "ready"); assert.equal(deck.progress.done, 5);
});

test("stopped at the check, only the check is done again", { skip }, async () => {
  const who = await person(); fail = { "/check": "day" }; let deck = await upload(who); assert.equal(deck.status, "paused");
  await app.Deck.updateOne({ _id: deck._id }, { $set: { pausedUntil: new Date(0) } }); fail = {}; deck = await again(who, deck._id);
  assert.deepEqual(calls, ["/check"]); assert.equal(deck.status, "ready"); assert.equal(deck.cards.length, 5);
});

test("after a change of language the groups are written again, not mixed", { skip }, async () => {
  const who = await person(), from = await starts(who); fail = { [from[2]]: "day" }; let deck = await upload(who);
  await app.User.updateOne({ _id: who.u._id }, { $set: { language: "Hindi" } }); fail = {}; deck = await again(who, deck._id);
  assert.equal(groups().length, 5); assert.equal(deck.progress.done, 5);
});

test("the steps of an upload are private, hold no study text, and go with the upload and the account", { skip }, async () => {
  const a = await person(), b = await person(), deck = await upload(a), rows = c => mongoose.connection.db.collection(c);
  assert.equal((await call(b, "GET", `/decks/${deck._id}/steps`)).s, 404);
  const held = await rows("graph_checkpoints").find({ thread_id: String(deck._id) }).toArray(); assert.ok(held.length > 5);
  assert.ok(!held.some(x => x.checkpoint.value("utf8").toString().includes("thermodynamics")));
  const second = await upload(a); assert.ok((await call(a, "DELETE", `/decks/${deck._id}`)).s < 300);
  for (const c of ["graph_checkpoints", "graph_writes"]) assert.equal(await rows(c).countDocuments({ thread_id: String(deck._id) }), 0);
  assert.equal((await call(a, "DELETE", "/me")).s, 200);
  for (const c of ["graph_checkpoints", "graph_writes"]) assert.equal(await rows(c).countDocuments({ thread_id: String(second._id) }), 0);
});

test("every call of every step is in the record the allowance is counted from", { skip }, async () => {
  const who = await person(); await upload(who);
  const rows = await app.AgentCall.find({ user: who.u._id }).lean(); assert.deepEqual(rows.map(r => r.route).sort(), ["/check", ...Array(5).fill("/summarise")]);
  assert.equal((await app.allowance(who.u._id)).used, 6);
});

test("a group that times out is cut in half and each half is asked once", { skip }, async () => {
  const who = await person(), from = await starts(who); fail = { [from[2]]: "timeout" };
  const deck = await upload(who), asked = groups();
  assert.equal(asked.length, 5 + 2); // four groups asked once, and group 3 three times: the whole group (timed out), then its two halves
  assert.equal(asked.filter(c => c === `/summarise ${from[2]}`).length, 2); // the whole group, which timed out, and its first half, which starts on the same page
  assert.equal(new Set(asked).size, 6); // five different first pages, and the second half has its own
  assert.equal(deck.status, "ready"); assert.equal(deck.progress.of, 6); assert.equal(deck.progress.done, 6); assert.ok(!deck.progress.failed);
});
