// Edge cases, one named test each, against the real routes and a temporary MongoDB. The agents service is a stand-in.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process"; import { mkdtemp, readdir, rm } from "node:fs/promises"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { request } from "node:http";
import { LIMITS, chunkPages, partsOf, stripRepeated, videoLink, transcriptProblem, estimateCalls } from "../intake/ingest.js";
import { dayBounds } from "../../shared/studyday.js"; import { plan, resolveDeadline } from "../study/planner.js"; import { loadSyllabus, SYLLABUS_IDS } from "../study/syllabus.js"; import { headingTree } from "../study/headings.js";

const DAY = 864e5, HOUR = 36e5, MONGOD = spawnSync("mongod", ["--version"]).status === 0, PORT = 27300 + (process.pid % 500);
const skip = MONGOD ? false : "mongod is not installed";
let base, app, mongoose, mongod, dbDir, uploads, real, calls = [], extracts = [], mode = "ok", hold = null;

const startMongo = () => { mongod = spawn("mongod", ["--dbpath", dbDir, "--port", String(PORT), "--bind_ip", "127.0.0.1", "--quiet"], { stdio: "ignore" }); };
const stopMongo = () => new Promise(done => { mongod.once("exit", done); mongod.kill("SIGTERM"); });
const summary = text => ({ summary: "s", outline: [], mcqs: [{ topic: "Heat", q: "which?", options: ["a", "b", "c", "d"], answer: 0, explanation: "e" }], cards: [{ topic: "Heat", q: "a?", a: "b" }], covered: text.length, total: text.length });
before(async () => {
  if (skip) return;
  dbDir = await mkdtemp(join(tmpdir(), "ff-edge-db-")); uploads = await mkdtemp(join(tmpdir(), "ff-edge-up-")); startMongo();
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", GROUP_CHARS: "120000", JWT_SECRET: "test-secret-".repeat(4), UPLOAD_DIR: uploads, S3_BUCKET: "", AGENTS_URL: "http://127.0.0.1:8001", MAX_UPLOAD_JOBS: "3" });
  app = await import("../index.js"); mongoose = (await import("mongoose")).default;
  await mongoose.connect(`mongodb://127.0.0.1:${PORT}/edges`, { serverSelectionTimeoutMS: 20000 });
  await Promise.all(Object.values(mongoose.models).map(m => m.init().catch(() => {})));
  real = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    const u = new URL(url); if (u.port !== "8001") return real(url, o);
    calls.push(u.pathname);
    const reply = (b, status = 200) => new Response(JSON.stringify(b), { status });
    if (mode === "down") throw new TypeError("connection refused");
    if (u.pathname.startsWith("/jobs")) return reply({ status: "running" });
    if (u.pathname === "/extract") { extracts.push(u.searchParams.get("only") || "all"); const only = (u.searchParams.get("only") || "1,2,3").split(",").map(Number);
      return reply({ unit: "page", pages: only.map(n => ({ n, text: `Page ${n}. ` + NOTES, route: "local" })), routes: { local: only.length }, failed: 0 }); }
    if (mode === "daily" && u.pathname !== "/extract") return new Response(JSON.stringify({ detail: "Gemini's daily allowance is used up." }), { status: 429, headers: { "x-agent-limit": "gemini-day", "x-agent-call": JSON.stringify({ calls: 1, limit: "gemini-day", spent: ["main", "spare"] }) } });
    if (mode === "timeout") throw Object.assign(new Error("slow"), { name: "TimeoutError" });
    if (mode === "badkey") return new Response(JSON.stringify({ detail: "It could not finish." }), { status: 502, headers: { "x-agent-call": JSON.stringify({ calls: 1, setup: true, attempts: [{ seconds: 0.2, outcome: "400", model: "main" }] }) } });
    if (mode === "empty") return new Response(JSON.stringify({ detail: "It could not finish." }), { status: 502, headers: { "x-agent-call": JSON.stringify({ calls: 2, attempts: [{ seconds: 1, outcome: "empty", model: "main" }, { seconds: 1, outcome: "empty", model: "main" }] }) } });
    if (/^\d+$/.test(mode)) return new Response(JSON.stringify({ detail: "It could not finish." }), { status: +mode, headers: { "x-agent-call": JSON.stringify({ calls: 1, attempts: [{ seconds: 12.3, outcome: mode, model: "main" }] }) } });
    if (hold) await hold;
    if (u.pathname === "/summarise") return reply(summary(JSON.parse(o.body).text));
    if (u.pathname === "/digest") return reply({ chunks: JSON.parse(o.body).chunks.map(c => ({ id: c.id, notes: "n" + c.id })) });
    return reply({ note: "n", turns: [] });
  };
  await new Promise(r => app.server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${app.server.address().port}/api`;
});
after(async () => {
  if (skip) return;
  globalThis.fetch = real; await new Promise(r => app.server.close(r)); await mongoose.disconnect(); await stopMongo();
  await rm(dbDir, { recursive: true, force: true }); await rm(uploads, { recursive: true, force: true });
});

let n = 0;
const person = async (more = {}) => { const u = await app.User.create({ email: `edge${++n}@example.com`, exam: "Other", timezone: "Asia/Kolkata", ...more });
  return { u, token: app.issue({ cookie() {} }, u).token }; };
const call = async (who, method, path, body) => { const form = body instanceof FormData;
  const r = await real(base + path, { method, headers: { authorization: "Bearer " + who.token, "x-requested-with": "focusflow", ...(body && !form && { "content-type": "application/json" }) }, body: body ? (form ? body : JSON.stringify(body)) : undefined });
  return { s: r.status, d: await r.json().catch(() => null) }; };
const NOTES = "Entropy of an isolated system never decreases during a process. ".repeat(8);
const file = (name, text = NOTES) => { const fd = new FormData(); fd.append("file", new Blob([text]), name); return fd; };
const done = async id => { for (let i = 0; i < 200; i++) { const d = await app.Deck.findById(id).lean(); if (d && d.status !== "stored") return d; await new Promise(r => setTimeout(r, 25)); } throw new Error("still being read"); };
const upload = async (who, body) => { const r = await call(who, "POST", "/upload", body); assert.equal(r.s, 202, JSON.stringify(r.d)); return done(r.d.id); };

// ---------- upload ----------
test("repeated headers, footers and page numbers are left out of the parts", () => {
  const pages = [1, 2, 3, 4].map(i => ({ n: i, text: `Physics II, Unit 3\nIdea ${"abcd"[i - 1]} about waves and their energy.\nSecond line of idea ${"abcd"[i - 1]}.\nAn Institute of Somewhere\nPage ${i} of 4` }));
  const text = chunkPages(pages).map(c => c.text).join("\n");
  assert.doesNotMatch(text, /Physics II|Institute of Somewhere|Page \d of 4/); assert.match(text, /Idea a[\s\S]*Idea d/);
  assert.match(pages[0].text, /Physics II/, "the stored page keeps them");
  assert.equal(stripRepeated([{ n: 1, text: "Only line" }, { n: 2, text: "Only line" }, { n: 3, text: "Only line" }])[0].text, "Only line");
});
test("an empty or very short extraction is refused clearly", { skip }, async () => {
  const who = await person(); const d = await upload(who, file("short.txt", "Too short."));
  assert.equal(d.status, "failed");
});
test("one very long paragraph with no headings is cut into parts without losing words", () => {
  const text = "word ".repeat(20_000), chunks = chunkPages([{ n: 1, text }]);
  assert.ok(chunks.length > 1 && chunks.every(c => c.text.length <= LIMITS.chunkChars));
  assert.equal(chunks.map(c => (c.text.match(/word/g) || []).length).reduce((a, b) => a + b), 20_000);
});
test("Unicode, very long and path-traversal file names are safe", { skip }, async () => {
  const who = await person();
  const hindi = await upload(who, file("ऊष्मागतिकी नोट्स.txt", NOTES + "a")); assert.equal(hindi.title, "ऊष्मागतिकी नोट्स.txt"); assert.equal(hindi.status, "ready");
  const long = await upload(who, file("x".repeat(400) + ".txt", NOTES + "b")); assert.ok(long.title.length <= 200); assert.equal(long.ext, "txt"); assert.equal(long.status, "ready");
  const up = await upload(who, file("../../../etc/passwd.txt", NOTES + "c"));
  assert.ok(!up.fileKey.includes("/..") && up.fileKey.startsWith(`${who.u.id}/`) && up.fileKey.split("/").length === 2, up.fileKey);
  assert.ok((await readdir(uploads)).every(x => /^[0-9a-f]{24}$/.test(x)), "nothing is written beside the folders of accounts");
});
test("the same file twice reuses what was already worked out", { skip }, async () => {
  const who = await person(), text = "A long file about rates of reaction and their temperature dependence. ".repeat(400);
  calls = []; await upload(who, file("same.txt", text)); assert.ok(calls.includes("/summarise"));
  const first = await app.Deck.findOne({ user: who.u._id }).lean(); assert.equal(first.status, "ready");
  calls = []; const r = await call(who, "POST", "/upload", file("same.txt", text)); // the same bytes: the earlier deck is shown, no job, no call, no second deck
  assert.equal(r.s, 200); assert.equal(r.d.duplicate, true); assert.equal(r.d.id, String(first._id)); assert.deepEqual(calls, []); assert.equal(await app.Deck.countDocuments({ user: who.u._id }), 1);
});
test("an upload cut off half-way leaves no job and no file", { skip }, async () => {
  const who = await person(), before = (await readdir(uploads)).length;
  await new Promise(resolve => { const r = request(base + "/upload", { method: "POST", headers: { authorization: "Bearer " + who.token, "x-requested-with": "focusflow", "content-type": "multipart/form-data; boundary=x", "content-length": 100000 } });
    r.on("error", () => {}); r.write('--x\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\n\r\nhalf'); setTimeout(() => { r.destroy(); setTimeout(resolve, 200); }, 100); });
  assert.equal(await app.Deck.countDocuments({ user: who.u._id }), 0); assert.equal((await readdir(uploads)).length, before);
});
test("a job stuck in processing times out and can be tried again", { skip }, async () => {
  const who = await person(); mode = "down";
  let d = await upload(who, file("retry.txt", NOTES + "retry")); assert.equal(d.status, "failed"); mode = "ok";
  await app.Deck.updateOne({ _id: d._id }, { $set: { status: "stored", startedAt: new Date(Date.now() - 21 * 60e3) } });
  await app.sweepStuck(); assert.equal((await app.Deck.findById(d._id).lean()).status, "failed");
  assert.equal((await call(who, "POST", `/decks/${d._id}/retry`, {})).s, 202); d = await done(d._id); assert.equal(d.status, "ready");
  assert.equal((await call(who, "POST", `/decks/${d._id}/retry`, {})).s, 409);
});
test("a service failure does not blame the file, keeps it, and can be tried again", { skip }, async () => {
  const NO_ANSWER = "The study agents did not answer in time. Your file is kept. Try again in a few minutes.", who = await person(); let d;
  try {
    for (const [m, outcome] of [["429", "429"], ["502", "502"], ["503", "503"], ["504", "504"], ["timeout", "timeout"], ["down", "no connection"], ["empty", "empty"]]) {
      mode = m; d = await upload(who, file(`service-${m}.txt`, NOTES + "service " + m));
      assert.equal(d.status, "failed"); assert.equal(d.failure.cause, "busy", m); assert.equal(d.failure.error, NO_ANSWER); assert.equal(d.failure.last.outcome, outcome); assert.ok(d.fileKey);
    }
    const shown = (await call(who, "GET", "/decks")).d.find(x => x.title === "service-503.txt"); assert.deepEqual(shown.failure, { cause: "busy", error: NO_ANSWER });
    assert.doesNotMatch(JSON.stringify((await call(who, "GET", "/decks")).d), /HTTP|"main"|gemini|outcome/i);
    const row = await app.AgentCall.findOne({ deck: shown._id }).lean(); assert.deepEqual(row.attempts, [{ seconds: 12.3, outcome: "503", model: "main" }]);
    mode = "503"; const fd = new FormData(); fd.append("text", NOTES + "pasted"); const pasted = await upload(who, fd); // pasted text has no stored file, but its text is kept
    mode = "ok";
    for (const x of [d, pasted]) { assert.equal((await call(who, "POST", `/decks/${x._id}/retry`, {})).s, 202); const again = await done(x._id); assert.equal(again.status, "ready"); assert.equal(again.failure, undefined); }
  } finally { mode = "ok"; }
  assert.equal((await upload(who, file("empty.txt", "Too short."))).failure.cause, "file_problem");
});
test("a refused key or token is shown as a setup problem, and an unexplained failure as unknown", { skip }, async () => {
  const who = await person();
  try {
    for (const [m, cause] of [["401", "not_configured"], ["403", "not_configured"], ["400", "unknown"]]) {
      mode = m; const d = await upload(who, file(`setup-${m}.txt`, NOTES + "setup " + m));
      assert.equal(d.status, "failed"); assert.equal(d.failure.cause, cause, m); assert.equal(d.failure.last?.outcome, cause === "unknown" ? undefined : m);
    }
  } finally { mode = "ok"; }
  await app.Deck.create({ user: who.u._id, title: "old", status: "failed", pausedModels: ["gemini-x"], failure: { cause: "service", error: "HTTP 401", last: { seconds: 0, outcome: "401", model: "gemini-x" } } });
  const sent = (await call(who, "GET", "/decks")).d;
  assert.doesNotMatch(JSON.stringify(sent), /HTTP|gemini|"main"|outcome|pausedModels/i);
  assert.deepEqual(sent.find(d => d.title === "old").failure, { cause: "not_configured", error: "Study agents are not set up correctly. This is not a problem with your file. Your file is kept." });
});
test("a key Gemini does not know is a setup problem, and the stored file is read again once it is mended", { skip }, async () => {
  const who = await person(); let d;
  try { mode = "badkey"; d = await upload(who, file("bad-key.txt", NOTES + "bad key")); } finally { mode = "ok"; }
  assert.equal(d.failure.cause, "not_configured"); assert.ok(d.fileKey);
  const sent = (await call(who, "GET", "/decks")).d;
  assert.doesNotMatch(JSON.stringify(sent), /HTTP|"main"|gemini|outcome|API_KEY/i); assert.equal(sent[0].failure.cause, "not_configured");
  assert.equal((await call(who, "POST", `/decks/${d._id}/retry`, {})).s, 202); const again = await done(d._id);
  assert.equal(again.status, "ready"); assert.equal(again.fileKey, d.fileKey); assert.equal(await app.Deck.countDocuments({ user: who.u._id }), 1);
});
test("at most two jobs a person, and a limit for everyone together", { skip }, async () => {
  const a = await person(), b = await person(), c = await person(); let free; hold = new Promise(r => (free = r));
  const send = (who, tag) => call(who, "POST", "/upload", file(tag + ".txt", NOTES + tag));
  try {
    const first = await send(a, "one"), second = await send(a, "two"); assert.deepEqual([first.s, second.s], [202, 202]);
    assert.equal((await send(a, "three")).s, 429, "two for one person");
    const other = await send(b, "four"); assert.equal(other.s, 202);
    const full = await send(c, "five"); assert.equal(full.s, 503); assert.match(full.d.error, /Many files/);
    free(); hold = null; for (const r of [first, second, other]) await done(r.d.id);
  } finally { free(); hold = null; }
});
test("the learner closes the tab and finds the result later", { skip }, async () => {
  const who = await person(); const r = await call(who, "POST", "/upload", file("tab.txt", NOTES + "tab")); await done(r.d.id); // no socket was ever opened
  const list = await call(who, "GET", "/decks"); assert.equal(list.d[0].status, "ready"); assert.equal(list.d[0].cards.length, 1);
});

// ---------- YouTube ----------
class YoutubeTranscriptVideoUnavailableError extends Error {} class YoutubeTranscriptDisabledError extends Error {} class YoutubeTranscriptTooManyRequestError extends Error {}
test("private, age-restricted and live videos get a plain reason", () => assert.match(transcriptProblem(new YoutubeTranscriptVideoUnavailableError()), /private.*age-restricted.*live/));
test("captions turned off are said so", () => assert.match(transcriptProblem(new YoutubeTranscriptDisabledError()), /no captions/));
test("a transcript blocked from the server is said so", () => assert.match(transcriptProblem(new YoutubeTranscriptTooManyRequestError()), /refusing requests from this server/));
test("a playlist link is refused and Shorts and live links are understood", () => {
  assert.match(videoLink("https://www.youtube.com/playlist?list=PL1").error, /one video/); assert.match(videoLink("https://www.youtube.com/watch?list=PL1").error, /one video/);
  assert.equal(videoLink("https://www.youtube.com/shorts/abcdefghijk").url, "https://www.youtube.com/watch?v=abcdefghijk");
  assert.equal(videoLink("https://youtube.com/live/abcdefghijk?feature=share").url, "https://www.youtube.com/watch?v=abcdefghijk");
  assert.equal(videoLink("https://youtu.be/abcdefghijk").url, "https://youtu.be/abcdefghijk");
});
test("a three-hour video is read in parts within the call limit", () => {
  const pages = partsOf("and so the next point about this topic is that ".repeat(4000)); // about 190,000 characters, three hours of speech
  assert.ok(chunkPages(pages, "part").length >= 16); assert.ok(estimateCalls(pages, { unit: "part" }).total <= LIMITS.calls);
});

// ---------- agents down or out of allowance ----------
test("with the agents unavailable, reviews and the plan still work", { skip }, async () => {
  const who = await person(); const d = await upload(who, file("degraded.txt", NOTES + "degraded")); mode = "down";
  try {
    assert.equal((await call(who, "GET", "/today")).s, 200);
    assert.equal((await call(who, "POST", "/review", { deck: d._id, card: d.cards[0]._id, grade: 2, id: "x1" })).s, 200);
  } finally { mode = "ok"; }
});

// ---------- planner ----------
const topics = Array.from({ length: 30 }, (_, i) => ({ id: "t" + i, name: "Topic " + i, weight: null }));
const build = (deadline, settings, mastery = {}) => plan(topics, mastery, new Date("2027-01-10T12:00:00+05:30"), deadline, settings);
test("a deadline in the past gives an empty plan and no error text of blame", () => {
  const p = build("2027-01-01T00:00:00+05:30"); assert.equal(p.days.length, 0); assert.equal(p.feasibility.hoursAvailable, 0);
});
test("a deadline today or within hours plans only the time there is", () => {
  const today = build("2027-01-10T18:00:00+05:30"); assert.equal(today.days.length, 1); assert.ok(today.feasibility.hoursAvailable <= 6);
  const hours = build({ within: { value: 3, unit: "hours" } }); assert.equal(hours.days.length, 1); assert.equal(hours.feasibility.hoursAvailable, 3);
  assert.throws(() => resolveDeadline({ within: { value: 0, unit: "hours" } }, new Date()), /number of hours/);
});
test("days begin and end at midnight where the learner is", () => {
  const at = new Date("2027-01-10T19:00:00Z"); // 00:30 on the 11th in India, 14:00 on the 10th in New York
  const first = tz => plan(topics, {}, at, new Date(+at + 5 * DAY), { timezone: tz }).days[0].date;
  assert.equal(first("Asia/Kolkata"), "2027-01-11"); assert.equal(first("America/New_York"), "2027-01-10");
});
test("zero or more than sixteen study hours a day are refused", { skip }, async () => {
  const who = await person({ exam: "JEE", examDate: new Date(Date.now() + 30 * DAY) });
  for (const hoursPerDay of [0, -1, 17, "3"]) assert.equal((await call(who, "POST", "/plan/rebuild", { hoursPerDay })).s, 400, String(hoursPerDay));
});
test("with no syllabus chosen the plan says what it needs", { skip }, async () => {
  const who = await person({ exam: "NEET", examDate: new Date(Date.now() + 30 * DAY) });
  const r = await call(who, "POST", "/plan/rebuild", {}); assert.equal(r.s, 400); assert.match(r.d.error, /study material/);
});
test("every unit rated three still gives a plan of revision", () => {
  const p = build(new Date("2027-02-10"), {}, Object.fromEntries(topics.map(t => [t.id, 1])));
  assert.equal(p.feasibility.shortfallHours, 0); assert.ok(p.days.some(d => d.tasks.length));
});
test("a very large shortfall is stated as figures, without alarm", () => {
  const f = build({ within: { value: 1, unit: "hours" } }).feasibility; assert.ok(f.shortfallHours > 50); assert.ok(f.deferred.length >= 29);
  assert.doesNotMatch(JSON.stringify(f), /!|fail|impossible|too late/i);
});
test("syllabus unit ids carry no year, so ratings survive a new syllabus", () => {
  for (const id of SYLLABUS_IDS) { const s = loadSyllabus(id); assert.ok(Number.isInteger(s.year)); assert.ok(s.units.every(u => !/20\d\d/.test(u.id)), id); }
});

// ---------- review and tests ----------
test("a month away shows at most a day's worth of cards, not thousands", { skip }, async () => {
  const ahead = new Date().getUTCHours() - 12; // a zone where it is about noon: after the stop time Today offers nothing
  const who = await person({ timezone: `Etc/GMT${ahead < 0 ? "" : "+"}${ahead}` }), due = new Date(Date.now() - 30 * DAY);
  await app.Deck.create({ user: who.u._id, title: "old", status: "ready", cards: Array.from({ length: 3000 }, (_, i) => ({ topic: "t" + (i % 7), q: "q" + i, a: "a", due })) });
  assert.equal((await call(who, "GET", "/today")).d.due.length, 40);
  const s = await call(who, "GET", "/session?minutes=40&mode=recall"); assert.ok(s.d.recall.length > 0 && s.d.recall.length <= 50);
});
test("a double click or an offline duplicate is counted once", { skip }, async () => {
  const who = await person(); const d = await upload(who, file("double.txt", NOTES + "double"));
  const send = () => call(who, "POST", "/review", { deck: d._id, card: d.cards[0]._id, grade: 2, id: "attempt-1:0" });
  const both = await Promise.all([send(), send()]); assert.ok(both.every(r => [200, 409].includes(r.s)));
  const card = async () => (await app.Deck.findById(d._id).lean()).cards[0];
  const once = await card(); assert.equal(once.memory.reps, 1); assert.equal((await send()).d.repeat, true); assert.equal((await card()).memory.reps, 1);
});
test("times are set by the server, whatever the device says", { skip }, async () => {
  const who = await person(); const d = await upload(who, file("clock.txt", NOTES + "clock"));
  await call(who, "POST", "/review", { deck: d._id, card: d.cards[0]._id, grade: 2, id: "c1", at: "2001-01-01", due: "2001-01-01" });
  await call(who, "POST", "/results", { attempt: "clock-1", at: "2001-01-01", topics: [{ topic: "Heat", correct: 1, total: 1, at: "2001-01-01" }], answers: [{ topic: "Heat", right: true, at: "2001-01-01" }] });
  const card = (await app.Deck.findById(d._id).lean()).cards[0]; assert.ok(new Date(card.memory.last_review) > Date.now() - HOUR);
  for (const M of [app.Result, app.Attempt]) assert.ok((await M.findOne({ user: who.u._id }).lean()).at > Date.now() - HOUR);
});
test("deleting a deck removes the answers given to it", { skip }, async () => {
  const who = await person(); const d = await upload(who, file("history.txt", NOTES + "history"));
  await call(who, "POST", "/results", { attempt: "h-1", topics: [{ topic: "Heat", correct: 1, total: 1 }], answers: [{ topic: "Heat", right: true, deck: String(d._id) }] });
  assert.equal((await call(who, "DELETE", `/decks/${d._id}`)).s, 200);
  assert.equal(await app.Attempt.countDocuments({ user: who.u._id }), 0); assert.equal(await app.Result.countDocuments({ user: who.u._id }), 0);
  assert.equal(await app.Material.countDocuments({ user: who.u._id }), 0); assert.equal(await app.ChunkNote.countDocuments({ user: who.u._id }), 0);
});
test("a second submission of the same paper is refused", { skip }, async () => {
  const who = await person({ exam: "JEE", examDate: new Date(Date.now() + 30 * DAY) }), body = { attempt: "paper-1", topics: [{ topic: "Heat", correct: 0, total: 1 }], answers: [] };
  assert.equal((await call(who, "POST", "/test/submit", body)).s, 200); assert.equal((await call(who, "POST", "/test/submit", body)).s, 409);
});

// ---------- accounts and data ----------
test("there is no password reset, and it is recorded as missing", { skip }, async () => {
  for (const p of ["/auth/reset", "/auth/forgot"]) assert.equal((await real(base + p, { method: "POST", headers: { "x-requested-with": "focusflow" } })).status, 404, p);
  assert.match((await (await import("node:fs/promises")).readFile(new URL("../../docs/STATUS.md", import.meta.url), "utf8")), /[Pp]assword reset.*(missing|not built)/);
});
test("signing out ends every sign-in", { skip }, async () => {
  const who = await person(), second = { token: app.issue({ cookie() {} }, who.u).token };
  assert.equal((await call(who, "POST", "/auth/logout", {})).s, 200);
  assert.equal((await call(second, "GET", "/decks")).s, 401);
});
test("stored model answers are kept for one person only", { skip }, async () => {
  const a = await person(), b = await person(), text = NOTES + "shared words";
  await upload(a, file("x.txt", text)); calls = []; await upload(b, file("x.txt", text)); assert.ok(calls.includes("/summarise"));
});
test("deleting the account removes everything, files and caches included", { skip }, async () => {
  const bcrypt = (await import("bcryptjs")).default, who = await person({ hash: await bcrypt.hash("river-lantern-47", 4) });
  await upload(who, file("gone.txt", "A long file about rates of reaction. ".repeat(600)));
  assert.equal((await call(who, "DELETE", "/me", { password: "river-lantern-47" })).s, 200);
  for (const name of Object.keys(mongoose.models).filter(x => !["User", "Allowance"].includes(x))) assert.equal(await mongoose.models[name].countDocuments({ user: who.u._id }), 0, name);
  assert.ok(await app.Allowance.exists({ _id: app.keyOfPerson(who.u.email) }), "only the day's count stays, under a hash of the address");
  assert.equal(await app.User.findById(who.u._id), null); assert.ok(!(await readdir(uploads)).includes(who.u.id));
});

// ---------- platform ----------
const node = (code, env) => spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd: new URL("..", import.meta.url), env: { PATH: process.env.PATH, FOCUSFLOW_TEST: "1", ...env }, encoding: "utf8", timeout: 30000 });
test("the trust-proxy setting is applied, so limits see the real address behind a proxy", () => {
  const r = node('const { app } = await import("./index.js"); console.log(JSON.stringify(app.get("trust proxy"))); process.exit(0)', { TRUST_PROXY: "1", JWT_SECRET: "s".repeat(40) });
  assert.equal(r.stdout.trim().split("\n").at(-1), "1", r.stderr);
});
test("a missing secret stops production at once and names it", () => {
  const r = node('await import("./index.js")', { NODE_ENV: "production", AGENTS_TOKEN: "t".repeat(32), JWT_SECRET: "" });
  assert.equal(r.status, 1); assert.match(r.stderr, /JWT_SECRET is required/);
});
test("the database is reconnected after it has been away", { skip, timeout: 60000 }, async () => {
  const who = await person(); await stopMongo();
  assert.equal((await real(base + "/decks", { headers: { authorization: "Bearer " + who.token } })).status, 503);
  startMongo(); for (let i = 0; i < 100 && mongoose.connection.readyState !== 1; i++) await new Promise(r => setTimeout(r, 200));
  assert.equal((await call(who, "GET", "/decks")).s, 200);
});
test("the largest file stays far from the 16 MB document limit", () => assert.ok(LIMITS.chars * 4 + LIMITS.pages * 100 < 16 * 1024 * 1024));
test("what jobs cost is removed after ninety days", { skip }, async () => {
  const ttl = (await app.AgentCall.collection.indexes()).find(i => i.expireAfterSeconds !== undefined);
  assert.deepEqual([ttl.key, ttl.expireAfterSeconds], [{ at: 1 }, 90 * 86400]);
});

test("one report removes a question from new sessions, with one of four reasons", { skip }, async () => {
  const who = await person();
  const d = await app.Deck.create({ user: who.u._id, title: "R", status: "ready", mcqs: [{ topic: "T", q: "Wrong one", options: ["a", "b", "c", "d"], answer: 0 }] });
  const report = body => call(who, "POST", "/report", body);
  for (const reason of ["", "two right options", "x".repeat(400), { $ne: 1 }, null]) assert.equal((await report({ deck: String(d._id), i: 0, reason })).s, 400);
  assert.equal((await report({ deck: String(d._id), i: 7, reason: "wrong" })).s, 404);
  const first = (await report({ deck: String(d._id), i: 0, reason: "wrong" })).d; assert.equal(first.reported, true);
  assert.deepEqual((await report({ deck: String(d._id), i: 0, reason: "unclear" })).d, first, "a second report is the same one, with the newer reason"); assert.equal((await app.Report.findOne({ user: who.u._id }).lean()).reason, "unclear");
  assert.equal((await app.Deck.findById(d._id)).mcqs[0].hidden, true);
  const other = await person();
  assert.equal((await call(other, "POST", "/report", { deck: String(d._id), i: 0, reason: "wrong" })).s, 404);
});


test("the data export holds the person's own records and no secrets", { skip }, async () => {
  const who = await person(), other = await person();
  await app.User.updateOne({ _id: who.u._id }, { $set: { hash: "not-a-real-hash" } });
  await app.Deck.create({ user: who.u._id, title: "Mine", status: "ready", fileKey: "secret/key" });
  await app.Deck.create({ user: other.u._id, title: "Theirs", status: "ready" });
  await app.Material.create({ user: who.u._id, deck: "d1", unit: "page", pages: [{ n: 1, text: "", route: "failed", why: "stopped the reader [reader: exit 137, no signal; last line: none]" }] });
  const out = await call(who, "GET", "/me/export");
  assert.equal(out.s, 200); assert.deepEqual(out.d.materials.map(m => m.title), ["Mine"]);
  assert.equal(out.d.extractedText[0].pages[0].why, "stopped the reader"); assert.doesNotMatch(JSON.stringify(out.d), /not-a-real-hash|secret\/key|Theirs|exit 137/);
  assert.equal((await real(base + "/me/export")).status, 401);
  assert.match((await real(base + "/health")).headers.get("x-request-id"), /^[0-9a-f-]{36}$/);
});

// ---------- the day's allowance ----------
const spend = (u, calls, ok = true) => app.Allowance.updateOne({ _id: app.keyOfPerson(u.email) }, { $inc: { used: ok ? calls : 0, tried: calls }, $setOnInsert: { resetAt: new Date(dayBounds(Date.now(), u.timezone).reset), startedAt: new Date() } }, { upsert: true });
test("only completed calls use the allowance, and the count is shown", { skip }, async () => {
  const p = await person(); await spend(p.u, 100, false); await spend(p.u, 7);
  const a = (await call(p, "GET", "/allowance")).d; assert.equal(a.left, 53); assert.equal(a.total, 60);
  assert.equal(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(a.resetAt)), "00:00");
});
test("a job stopped by our limit is paused, kept, and read again after the reset", { skip }, async () => {
  const p = await person(); await spend(p.u, 60); calls = [];
  const d = await upload(p, file("notes.txt"));
  assert.equal(d.status, "paused"); assert.equal(d.pausedBy, "ours"); assert.ok(d.pausedUntil > new Date()); assert.ok(d.fileKey, "the file is kept");
  assert.ok(!calls.includes("/summarise"), "no model call was made");
  assert.equal((await call(p, "POST", `/decks/${d._id}/retry`, {})).s, 409, "Try again is refused until the reset");
  assert.equal((await call(p, "GET", "/decks")).d[0].status, "paused", "a visit before the reset does not start it");
  // The reset: the counted day is over, and the pause has run out.
  await app.Allowance.updateOne({ _id: app.keyOfPerson(p.u.email) }, { $set: { resetAt: new Date(Date.now() - 1000) } }); await app.Deck.updateOne({ _id: d._id }, { $set: { pausedUntil: new Date(Date.now() - 1000) } });
  await call(p, "GET", "/decks"); const again = await done(d._id);
  assert.equal(again.status, "ready"); assert.equal(again.pausedUntil, undefined); assert.ok(calls.includes("/summarise"));
});
test("the five-minute sweep also resumes a paused file once its time has passed", { skip }, async () => {
  const p = await person(); await spend(p.u, 60); const d = await upload(p, file("sweep.txt"));
  assert.equal(d.status, "paused");
  await app.Allowance.deleteOne({ _id: app.keyOfPerson(p.u.email) }); await app.Deck.updateOne({ _id: d._id }, { $set: { pausedUntil: new Date(Date.now() - 1000) } });
  await app.resumePaused(); assert.equal((await done(d._id)).status, "ready");
});
test("Gemini's daily quota pauses the file until midnight Pacific time", { skip }, async () => {
  const p = await person(); mode = "daily";
  try { const d = await upload(p, file("gemini.txt")); assert.equal(d.status, "paused"); assert.equal(d.pausedBy, "gemini"); assert.deepEqual([...d.pausedModels], ["main", "spare"]);
    assert.equal(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d.pausedUntil), "00:00");
    const rec = await app.AgentCall.findOne({ user: p.u._id, limit: "gemini-day" }).lean(); assert.ok(rec, "recorded as Gemini's limit");
  } finally { mode = "ok"; }
});
test("a 24,784-character text is read in full", { skip }, async () => {
  const p = await person(), words = "Kirchhoff's current law states that the sum of currents into a node is zero. ", text = words.repeat(Math.ceil(24784 / words.length)).slice(0, 24784);
  const d = await upload(p, file("long.txt", text));
  assert.equal(d.status, "ready"); assert.equal(d.coverage.unit, "part"); assert.equal(d.coverage.covered, d.coverage.total);
  const m = await app.Material.findOne({ deck: String(d._id) }).lean(); assert.equal(m.pages.reduce((n, x) => n + x.text.length, 0) >= 24700, true);
});

// ---------- reading ----------
test("a retry reads again only the pages that failed, and keeps the rest", { skip }, async () => {
  const p = await person(), { writeFile, mkdir } = await import("node:fs/promises"), key = `${p.u._id}/retry.pdf`;
  await mkdir(join(uploads, String(p.u._id)), { recursive: true }); await writeFile(join(uploads, key), "%PDF-1.7 stand-in");
  const d = await app.Deck.create({ user: p.u._id, title: "retry.pdf", status: "failed", ext: "pdf", fileKey: key, fileHash: "h" });
  await app.Material.create({ user: p.u._id, deck: String(d._id), unit: "page", pages: [1, 2, 3].map(n => n === 2 ? { n, text: "", route: "failed", why: "took longer than 30 seconds" } : { n, text: `Kept page ${n}. ` + NOTES, route: "local" }) });
  await app.Report.create({ user: p.u._id, deck: String(d._id), qIndex: 4, question: "which?", reason: "unclear" }); // reported in the earlier reading
  extracts = [];
  assert.equal((await call(p, "POST", `/decks/${d._id}/retry`, {})).s, 202);
  const done2 = await done(d._id); assert.equal(done2.status, "ready", JSON.stringify(done2.coverage));
  assert.ok(done2.mcqs.length && done2.mcqs[0].hidden === true, "a reported question stays out when the file is read again"); assert.ok(done2.mcqs.slice(1).every(m => !m.hidden));
  assert.deepEqual(extracts, ["2"]); assert.equal(done2.coverage.covered, 3); assert.equal(done2.coverage.routes.failed, 0);
  const m = await app.Material.findOne({ deck: String(d._id) }).lean(); assert.match(m.pages[0].text, /^Kept page 1/); assert.match(m.pages[1].text, /^Page 2/);
});
// ---------- YouTube: the captions are read with the youtube-transcript package; no audio is fetched and no model listens ----------
test("a video link is studied from its captions, and a link that cannot be read says why", { skip }, async () => {
  const { YoutubeTranscript, YoutubeTranscriptDisabledError } = await import("youtube-transcript"), { io: connect } = await import("socket.io-client");
  const fetchTranscript = YoutubeTranscript.fetchTranscript, p = await person(), asked = [], failures = [];
  const s = connect(base.replace("/api", ""), { auth: { token: p.token }, transports: ["websocket"], reconnection: false, forceNew: true });
  await new Promise((ok, no) => { s.on("connect", ok); s.on("connect_error", no); }); s.on("job", e => e.stage === "failed" && failures.push(e.error));
  const add = url => { const fd = new FormData(); fd.append("url", url); return upload(p, fd); };
  try {
    YoutubeTranscript.fetchTranscript = async url => { asked.push(url); return NOTES.split(". ").map((text, i) => ({ text, offset: i * 1000, duration: 1000 })); };
    const good = await add("https://www.youtube.com/shorts/abcdefghijk");
    assert.equal(good.status, "ready"); assert.equal(good.cards.length, 1); assert.deepEqual(asked, ["https://www.youtube.com/watch?v=abcdefghijk"]);
    const kept = await app.Material.findOne({ deck: String(good._id) }).lean(); assert.match(kept.pages.map(x => x.text).join(" "), /Entropy of an isolated system/); assert.equal(good.video, "abcdefghijk"); assert.ok(kept.pages[0].times.length > 1);
    YoutubeTranscript.fetchTranscript = async () => { throw new YoutubeTranscriptDisabledError("abcdefghijk"); };
    const silent = await add("https://youtu.be/abcdefghijk"); assert.equal(silent.status, "failed"); assert.equal(silent.failure.cause, "no_captions");
    YoutubeTranscript.fetchTranscript = async () => { throw new TypeError("fetch failed"); };
    const other = await add("https://youtu.be/abcdefghijl"); assert.equal(other.status, "failed"); assert.equal(other.failure.cause, "unknown");
    await new Promise(r => setTimeout(r, 100)); assert.equal(failures.length, 2);
    assert.match(failures[0], /no captions that can be read.*paste the notes as text/); assert.match(failures[1], /could not be read.*paste the notes as text/); assert.doesNotMatch(failures[1], /fetch failed|TypeError/);
  } finally { YoutubeTranscript.fetchTranscript = fetchTranscript; s.close(); }
});
// ---------- study room ----------
test("two people in a room see each other, their progress, messages and timer, and who has left", { skip }, async () => {
  const { io: connect } = await import("socket.io-client"), wait = async (f, what) => { for (let i = 0; i < 200; i++) { if (f()) return; await new Promise(r => setTimeout(r, 10)); } assert.fail(what); };
  const first = await call(await person({ name: "Host" }), "POST", "/rooms", {}), code = first.d.code;
  const join = async name => { const p = await person({ name }), ticket = (await call(p, "POST", "/rooms/join", { code })).d.ticket, s = connect(base.replace("/api", ""), { auth: { token: p.token }, transports: ["websocket"], reconnection: false, forceNew: true }), seen = { said: [] };
    s.on("room:state", x => { seen.state = x; }); s.on("room:message", m => seen.said.push(`${m.name}: ${m.text}`)); await new Promise((ok, no) => { s.on("connect", ok); s.on("connect_error", no); });
    s.emit("room:join", ticket); return { s, seen }; };
  const a = await join("Asha"), b = await join("Ravi"), names = x => (x.seen.state?.members || []).map(m => m.name).join();
  try {
    await wait(() => names(a) === "Asha,Ravi" && names(b) === "Asha,Ravi", "both see both");
    a.s.emit("room:progress", code, { done: 3, total: 10 }); await wait(() => b.seen.state.members[0].done === 3 && b.seen.state.members[0].total === 10, "progress reaches the other");
    b.s.emit("room:message", code, "Starting now"); await wait(() => a.seen.said[0] === "Ravi: Starting now", "the message reaches the other");
    a.s.emit("room:timer", code, 25); await wait(() => b.seen.state.timer > 1490 && b.seen.state.timer <= 1500, "the timer is shared");
    b.s.emit("room:leave", code); await wait(() => names(a) === "Asha", "leaving is seen");
  } finally { a.s.close(); b.s.close(); }
});
test("headings from the layout engine become the outline", () => {
  const pages = [{ headings: [{ level: 1, title: "Unit 3" }, { level: 2, title: "First law" }] }, { headings: [{ level: 2, title: "Second law" }, { level: 1, title: "Unit 4" }] }];
  assert.deepEqual(headingTree(pages), [{ title: "Unit 3", children: [{ title: "First law", children: [] }, { title: "Second law", children: [] }] }, { title: "Unit 4", children: [] }]);
  assert.equal(headingTree([{ headings: [{ level: 1, title: "Only" }] }]), null);
});
test("the topic tree follows a skipped level and cleans marks, and is null without headings", () => {
  const fixture = [[1, "**Thermodynamics**"], [3, "First law"], [3, "Second law"], [2, "Entropy"], [3, "Isolated systems"], [1, "Waves"], [2, "`Interference`"]];
  const outline = (nodes, depth = 0) => nodes.flatMap(x => ["  ".repeat(depth) + x.title, ...outline(x.children, depth + 1)]);
  assert.deepEqual(outline(headingTree([{ headings: fixture.slice(0, 4).map(([level, title]) => ({ level, title })) }, {}, { headings: fixture.slice(4).map(([level, title]) => ({ level, title })) }])),
    ["Thermodynamics", "  First law", "  Second law", "  Entropy", "    Isolated systems", "Waves", "  Interference"]);
  assert.equal(headingTree([{ text: "plain" }]), null);
});
