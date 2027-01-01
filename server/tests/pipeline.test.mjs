// The upload steps as a graph, with checkpoints in a temporary MongoDB. The agents service is a stand-in, so no model is called.
import test, { before, after, beforeEach } from "node:test"; import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process"; import { mkdtemp, rm } from "node:fs/promises"; import { tmpdir } from "node:os"; import { join } from "node:path";

const skip = spawnSync("mongod", ["--version"]).status === 0 ? false : "mongod is not installed", PORT = 27000 + (process.pid % 500);
let held, app, mongoose, mongod, dbDir, uploads, real, base, calls = [], asked = [], fail = {}, n = 0;
const pages = Array.from({ length: 200 }, (_, i) => ({ n: i + 1, text: `Page ${i + 1} explains one idea in thermodynamics. `.repeat(55), route: "local" })); // five groups
const firstPage = text => +text.match(/\[Page (\d+)\]/)[1];
before(async () => {
  if (skip) return;
  dbDir = await mkdtemp(join(tmpdir(), "ff-graph-db-")); uploads = await mkdtemp(join(tmpdir(), "ff-graph-up-"));
  mongod = spawn("mongod", ["--dbpath", dbDir, "--port", String(PORT), "--bind_ip", "127.0.0.1", "--quiet"], { stdio: "ignore" });
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", GROUP_CHARS: "120000", JWT_SECRET: "test-secret-".repeat(4), UPLOAD_DIR: uploads, S3_BUCKET: "", AGENTS_URL: "http://127.0.0.1:8001" });
  app = await import("../index.js"); mongoose = (await import("mongoose")).default;
  await mongoose.connect(`mongodb://127.0.0.1:${PORT}/graph`, { serverSelectionTimeoutMS: 20000 });
  await Promise.all(Object.values(mongoose.models).map(m => m.init().catch(() => {})));
  real = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    const u = new URL(url); if (u.port !== "8001") return real(url, o);
    if (u.pathname.startsWith("/jobs")) return new Response(JSON.stringify({ status: "running" }));
    const reply = b => new Response(JSON.stringify(b), { headers: { "x-agent-call": JSON.stringify({ calls: u.pathname === "/summarise" ? 2 : 1, retries: 0, model: "main" }) } }), body = u.pathname === "/extract" ? null : JSON.parse(o.body), from = body?.text ? firstPage(body.text) : 0;
    calls.push(u.pathname + (from ? ` ${from}` : ""));
    const quiz = u.pathname === "/quiz" && fail.quiz;
    if (u.pathname === "/summarise" && fail.after?.[from] || quiz) { // the Summariser finished and the Quiz agent did not; "quiz": it fails when asked alone as well
      const [status, outcome, limit] = quiz || fail.after[from]; if (!quiz) delete fail.after[from];
      return new Response(JSON.stringify({ detail: "The quiz failed.", ...(!quiz && { kept: { summary: `s${from}`, outline: [{ heading: `h${from}`, points: ["p"] }], tree: [], prequestions: [`why ${from}?`], covered: 1, total: 1 }, completed: 1 }) }),
        { status, headers: { ...(limit && { "x-agent-limit": limit }), "x-agent-call": JSON.stringify({ calls: quiz ? 1 : 2, attempts: [{ seconds: 1, outcome, model: "main" }] }) } });
    }
    const how = fail[from] || fail[u.pathname];
    if (how === "hold") return new Promise(res => { held = () => res(answer(u, reply, body, from)); }); // answers when the test lets it
    if (how === "hang") return new Promise(() => {}); // the process stops here: this call never answers
    if (how === "day") return new Response(JSON.stringify({ detail: "used up" }), { status: 429, headers: { "x-agent-limit": "gemini-day", "x-agent-call": JSON.stringify({ calls: 1, limit: "gemini-day", attempts: [{ seconds: 0.2, outcome: "429", model: "main" }] }) } });
    if (how === "timeout") { delete fail[from]; return new Response(JSON.stringify({ detail: "The model failed." }), { status: 504, headers: { "x-agent-call": JSON.stringify({ calls: 1, attempts: [{ seconds: 90, outcome: "timeout", model: "main" }] }) } }); } // once: the next ask for the same page succeeds
    if (how) return new Response(JSON.stringify({ detail: "no" }), { status: how });
    return answer(u, reply, body, from);
  };
  const answer = (u, reply, body, from) => {
    if (u.pathname === "/extract") return reply({ unit: "page", pages, of: pages.length, routes: { local: pages.length }, failed: 0 });
    if (u.pathname === "/summarise") return reply({ summary: `s${from}`, outline: [], mcqs: [{ topic: "Heat", q: `m${from}?`, options: ["a", "b", "c", "d"], answer: 0 }], cards: [{ topic: "Heat", q: `c${from}?`, a: "b" }], covered: 1, total: 1 });
    if (u.pathname === "/quiz") { asked.push(body.points); return reply({ mcqs: [{ topic: "Heat", q: `m${from}?`, options: ["a", "b", "c", "d"], answer: 0 }], cards: [{ topic: "Heat", q: `c${from}-${body.text.length}?`, a: "b" }] }); }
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
beforeEach(() => { calls = []; asked = []; fail = {}; });

const person = async () => { const u = await app.User.create({ email: `graph${++n}@example.com`, exam: "Other", timezone: "Asia/Kolkata" }); return { u, token: app.issue({ cookie() {} }, u).token }; };
const call = async (who, method, path, body) => { const r = await real(base + path, { method, headers: { authorization: "Bearer " + who.token, "x-requested-with": "focusflow" }, body }); return { s: r.status, d: await r.json().catch(() => null) }; };
// The deck is read only once the job is over: a read begun earlier can hold the first group alone and arrive after the end.
const ended = async id => { for (let i = 0; i < 300; i++) { const d = !app.running.has(String(id)) && await app.Deck.findById(id).lean(); if (d && d.status !== "stored") return d; await new Promise(r => setTimeout(r, 25)); } throw new Error("still running"); };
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
  assert.equal((await app.allowance(who.u._id)).used, 11, "two calls for each of the five groups, and the check");
});

test("when only the quiz fails the summary is kept and shown, and trying again asks for the quiz alone", { skip }, async () => {
  const who = await person(), from = await starts(who), before = (await app.allowance(who.u._id)).used; fail = { after: { [from[1]]: [502, "503"] } };
  let deck = await upload(who); assert.equal(groups().length, 5); assert.ok(!calls.some(c => c.startsWith("/quiz")), "it is not asked again in the same run");
  assert.deepEqual([deck.status, deck.progress.done, deck.cards.length, deck.progress.failed.map(f => [f.group, f.error])], ["ready", 4, 4, [[2, "The model was not available."]]]);
  assert.equal(deck.summary, from.map(f => `s${f}`).join("\n\n"), "the summary of the group without a quiz is there");
  assert.equal((await app.allowance(who.u._id)).used - before, 4 * 2 + 1 + 1, "the Summariser's completed call is counted, the quiz that failed is not");
  fail = {}; deck = await again(who, deck._id);
  assert.deepEqual(calls, [`/quiz ${from[1]}`, "/check"]); assert.deepEqual(asked, [{ summary: `s${from[1]}`, outline: [{ heading: `h${from[1]}`, points: ["p"] }] }]);
  assert.deepEqual([deck.progress.done, deck.cards.length, deck.summary], [5, 5, from.map(f => `s${f}`).join("\n\n")]);
});

test("a quiz that times out is asked for again in two halves, and the summary is neither written again nor shown twice", { skip }, async () => {
  const who = await person(), from = await starts(who); fail = { after: { [from[2]]: [504, "timeout"] } };
  const deck = await upload(who); assert.equal(groups().length, 5); assert.equal(calls.filter(c => c.startsWith("/quiz")).length, 2); assert.deepEqual(asked.map(p => p.summary), [`s${from[2]}`, `s${from[2]}`]);
  assert.deepEqual([deck.status, deck.progress.done, deck.progress.of, deck.cards.length], ["ready", 6, 6, 6]); assert.equal(deck.summary, from.map(f => `s${f}`).join("\n\n"));
});

test("a one-group file whose quiz fails shows its summary; a spent allowance pauses it and the summary is not paid for twice", { skip }, async () => {
  const all = pages.splice(0), who = await person(); pages.push(...all.slice(0, 5));
  try {
    fail = { after: { 1: [502, "503"] } }; let deck = await upload(who);
    assert.deepEqual([deck.status, deck.summary, deck.cards.length, deck.progress.done, deck.progress.of], ["ready", "s1", 0, 0, 1]);
    fail = { quiz: [502, "503"] }; deck = await again(who, deck._id); assert.deepEqual([deck.status, deck.summary, calls], ["ready", "s1", ["/quiz 1"]], "still only the quiz");
    fail = {}; deck = await again(who, deck._id); assert.deepEqual([calls, deck.cards.length, deck.progress.done], [["/quiz 1", "/check"], 1, 1]);
    await app.ChunkNote.deleteMany({}); await app.AgentCall.deleteMany({}); fail = { after: { 1: [429, "429", "gemini-day"] } }; deck = await upload(who); assert.equal(deck.status, "paused");
    await app.Deck.updateOne({ _id: deck._id }, { $set: { pausedUntil: new Date(0) } }); fail = {}; deck = await again(who, deck._id); assert.deepEqual([calls, deck.status, deck.summary], [["/quiz 1", "/check"], "ready", "s1"]);
  } finally { pages.splice(0); pages.push(...all); }
});

test("a group that times out is cut in half and each half is asked once", { skip }, async () => {
  const who = await person(), from = await starts(who); fail = { [from[2]]: "timeout" };
  const deck = await upload(who), asked = groups();
  assert.equal(asked.length, 5 + 2); // four groups asked once, and group 3 three times: the whole group (timed out), then its two halves
  assert.equal(asked.filter(c => c === `/summarise ${from[2]}`).length, 2); // the whole group, which timed out, and its first half, which starts on the same page
  assert.equal(new Set(asked).size, 6); // five different first pages, and the second half has its own
  assert.equal(deck.status, "ready"); assert.equal(deck.progress.of, 6); assert.equal(deck.progress.done, 6); assert.ok(!deck.progress.failed);
});

test("the API stops at group 3 of 5: after the restart the job goes on from group 3 and asks for no finished group again", { skip }, async () => {
  const who = await person(), from = await starts(who); fail = { [from[2]]: "hang" };
  const fd = new FormData(); fd.append("file", new Blob(["%PDF-1.7 " + ++n]), "long.pdf"); const r = await call(who, "POST", "/upload", fd); assert.equal(r.s, 202);
  for (let i = 0; i < 200 && !calls.includes(`/summarise ${from[2]}`); i++) await new Promise(x => setTimeout(x, 25));
  assert.deepEqual(groups().map(c => +c.split(" ")[1]), from.slice(0, 3)); // groups 1 and 2 finished, group 3 was sent and never answered
  const held = await app.Deck.findById(r.d.id).lean(); assert.equal(held.status, "ready"); assert.ok(held.progress.done >= 1 && held.progress.done < 5 && held.progress.of === 5); // what is written is shown while the rest is written
  app.running.delete(r.d.id); // the process is gone: nothing runs any more, and only MongoDB remembers the job
  fail = {}; calls = []; assert.equal(await app.requeueRunning(), 1);
  const deck = await ended(r.d.id);
  assert.deepEqual(calls, [...from.slice(2).map(f => `/summarise ${f}`), "/check"]); // groups 3 to 5 and the check; no reading of the file, no group 1 or 2
  assert.equal(deck.status, "ready"); assert.equal(deck.progress.done, 5); assert.equal(deck.cards.length, 5);
});

test("the pages not read, and what reading them costs, are private to the owner", { skip }, async () => {
  const who = await person(), other = await person(), deck = await app.Deck.create({ user: who.u._id, title: "gaps.pdf", status: "ready" });
  await app.Material.updateOne({ user: who.u._id, deck: deck.id }, { $set: { unit: "page", total: 40, pages: Array.from({ length: 40 }, (_, i) => ({ n: i + 1, text: [4, 8, 30].includes(i + 1) ? "" : `Page ${i + 1} explains one idea. `.repeat(55), route: [4, 8, 30].includes(i + 1) ? "failed" : "local" })) } }, { upsert: true });
  assert.equal((await real(`${base}/decks/${deck.id}/gaps`)).status, 401);                         // no session
  assert.equal((await call(other, "GET", `/decks/${deck.id}/gaps`)).s, 404);                      // another person's file
  const mine = await call(who, "GET", `/decks/${deck.id}/gaps`); assert.equal(mine.s, 200);
  assert.deepEqual(mine.d.pages, [4, 8, 30]); assert.equal(mine.d.reading, 1); assert.ok(mine.d.groups >= 1 && mine.d.total === mine.d.reading + 2 * mine.d.groups + 1, JSON.stringify(mine.d));
  assert.equal(calls.length, 0); // asking what it would cost makes no call
  assert.equal((await real(`${base}/decks/${deck.id}/calls`)).status, 401); assert.equal((await call(other, "GET", `/decks/${deck.id}/calls`)).s, 404); // the record of its model calls is private too
  assert.deepEqual((await call(who, "GET", `/decks/${deck.id}/calls`)).d, []);
});

// The account is deleted while a job is waiting on the model. When the answer arrives the job must write nothing for that person.
const nothingLeft = async id => { const one = { user: id }; return [await app.Deck.countDocuments(one), await app.Material.countDocuments(one), await app.ChunkNote.countDocuments(one)]; };
for (const [where, at] of [["reading the file", "/extract"], ["writing group 3", "group"]]) test(`a job whose account is deleted while ${where} writes nothing afterwards`, { skip }, async () => {
  const who = await person(), from = await starts(who); fail = { [at === "group" ? from[2] : at]: "hold" }; held = null;
  const fd = new FormData(); fd.append("file", new Blob(["%PDF-1.7 " + ++n]), "long.pdf"); const r = await call(who, "POST", "/upload", fd); assert.equal(r.s, 202);
  for (let i = 0; i < 200 && !held; i++) await new Promise(x => setTimeout(x, 25));
  assert.ok(held, "the job is waiting on the model");
  const gone = await call(who, "DELETE", "/me", JSON.stringify({})); assert.equal(gone.s, 200, JSON.stringify(gone.d));
  assert.deepEqual(await nothingLeft(who.u._id), [0, 0, 0], "everything of theirs is gone at deletion");
  fail = {}; held(); for (let i = 0; i < 300 && app.running.has(String(r.d.id)); i++) await new Promise(x => setTimeout(x, 25));
  assert.equal(app.running.has(String(r.d.id)), false, "the job has ended");
  assert.deepEqual(await nothingLeft(who.u._id), [0, 0, 0], "the job wrote no deck, material or note after the deletion");
  assert.equal(await app.User.countDocuments({ _id: who.u._id }), 0);
});
