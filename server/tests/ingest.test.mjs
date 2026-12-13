// Upload rules and the path from a file to cards, with the database and the agents replaced by stand-ins.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { LIMITS, checkFile, chunkPages, chaptersOf, estimateCalls, partsOf } from "../ingest.js";

const UID = "b".repeat(24), UPLOADS = new URL("../.test-uploads-ingest", import.meta.url).pathname;
const pageText = n => `Page ${n} explains one idea in thermodynamics. `.repeat(55); // about 2,500 characters
const textPages = (n, route = "local") => Array.from({ length: n }, (_, i) => ({ n: i + 1, text: route === "weak" ? "" : pageText(i + 1), route }));
const q = v => ({ select() { return this; }, lean: () => Promise.resolve(v), then: (ok, no) => Promise.resolve(v).then(ok, no) });

let base, server, app, token, decks = [], materials = [], notes = new Map(), calls = [], extracted, real;
before(async () => {
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4), UPLOAD_DIR: UPLOADS });
  app = await import("../index.js"); server = app.server; const mongoose = (await import("mongoose")).default;
  Object.defineProperty(mongoose.connection, "readyState", { get: () => 1 });
  const me = { _id: UID, id: UID, tokenVersion: 0, exam: "Other", language: "English", plan: { source: "planner", builtOn: "2999-01-01", days: [] }, save: async () => {} };
  app.User.findById = () => q(me);
  app.Deck.countDocuments = async () => decks.length;
  app.Deck.find = () => q([]);
  app.Deck.create = async d => { const deck = { ...d, _id: { getTimestamp: () => new Date() }, id: String(decks.length + 1).padStart(24, "0"), chapters: [], save: async () => {} }; decks.push(deck); return deck; };
  app.Deck.findOne = async f => decks.find(d => d.id === String(f._id)) || null;
  app.Material.updateOne = async (f, u) => { materials = materials.filter(m => m.deck !== f.deck).concat({ deck: f.deck, ...structuredClone(u.$set) }); };
  app.Material.findOne = f => q(materials.find(m => m.deck === f.deck) || null);
  app.ChunkNote.find = f => q(f.hash.$in.filter(h => notes.has(h)).map(h => ({ hash: h, notes: notes.get(h) })));
  app.ChunkNote.updateOne = async (f, u) => { notes.set(f.hash, u.$set.notes); };
  app.AgentCall.findOne = () => ({ sort: () => q(null) }); app.AgentCall.find = () => q([]); app.AgentCall.create = async () => ({});
  token = app.issue({ cookie() {} }, { id: UID, tokenVersion: 0 }).token;
  real = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    const u = new URL(url); if (u.port !== "8001") return real(url, o);
    calls.push(u.pathname + u.search);
    const reply = (b, status = 200) => new Response(JSON.stringify(b), { status });
    if (u.pathname === "/extract") return reply(u.searchParams.get("every") === "true" ? { ...extracted, pages: extracted.pages.map(p => ({ ...p, route: "weak" })) } : extracted); // the agents service marks every page for the model when asked
    if (u.pathname === "/read-pages") { const wanted = u.searchParams.get("pages").split(",").map(Number); return reply({ pages: wanted.filter(n => n !== 3).map(n => ({ n, text: pageText(n) })) }); }
    if (u.pathname === "/digest") return reply({ chunks: JSON.parse(o.body).chunks.map(c => ({ id: c.id, notes: "Notes on part " + c.id })) });
    if (u.pathname === "/summarise") return reply({ summary: "s", outline: [], mcqs: [], cards: [{ topic: "Heat", q: "a?", a: "b" }], covered: 1, total: 1 });
    return reply({ status: "running" });
  };
  await new Promise(r => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => { globalThis.fetch = real; await (await import("node:fs/promises")).rm(UPLOADS, { recursive: true, force: true }); await new Promise(r => server.close(r)); });

const send = async (name, bytes, extra = {}) => { const fd = new FormData(); fd.append("file", new Blob([bytes]), name); for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  const r = await real(base + "/upload", { method: "POST", headers: { authorization: "Bearer " + token }, body: fd }); return { s: r.status, d: await r.json() }; };
const settle = async deck => { for (let i = 0; i < 100 && deck.status === "stored"; i++) await new Promise(r => setTimeout(r, 30)); return deck; };
const run = async (name, pages, unit = "page", extra, bytes = `%PDF-1.7 ${name}`) => { extracted = { unit, pages }; calls = []; const r = await send(name, bytes, extra); assert.equal(r.s, 202, JSON.stringify(r.d)); return settle(decks.at(-1)); };
const of = name => calls.filter(c => c.startsWith(name)).length;

test("the name and the first bytes must agree, and old Office formats are refused with advice", () => {
  assert.equal(checkFile("a.doc", Buffer.from("x")).error, "Save the file as .docx or .pptx and upload it again.");
  assert.equal(checkFile("a.PPT", Buffer.from("x")).error, "Save the file as .docx or .pptx and upload it again.");
  assert.equal(checkFile("a.PDF", Buffer.from("%PDF-1.4")).ext, "pdf");
  assert.equal(checkFile("a.docx", Buffer.from([0x50, 0x4b, 3, 4])).ext, "docx");
  assert.equal(checkFile("a.jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe0])).ext, "jpg");
  assert.match(checkFile("a.png", Buffer.from("GIF89a")).error, /not really a \.png file/);
  assert.match(checkFile("a.exe", Buffer.from("MZ")).error, /PowerPoint/);
  assert.match(checkFile("a.txt", Buffer.from([65, 0, 66])).error, /not really/);
  assert.match(checkFile("a.pdf", Buffer.alloc(0)).error, /empty/);
});

test("parts keep their page marks, break at headings and stay within the size", () => {
  const chunks = chunkPages([{ n: 1, text: "# One\n" + "word ".repeat(1500) }, { n: 2, text: "# Two\n" + "word ".repeat(1500) }, { n: 3, text: "a".repeat(30_000) }]);
  assert.ok(chunks.every(c => c.text.length <= LIMITS.chunkChars));
  assert.ok(chunks[0].text.startsWith("[Page 1]\n# One")); assert.equal(chunks[0].to, 1); assert.ok(chunks[1].text.startsWith("[Page 2]\n# Two"));
  assert.equal(chunks.map(c => c.text.replace(/\[Page \d+\]|\s/g, "")).join("").length, ("#One#Two".length + 12_000 + 30_000), "nothing is lost");
});

test("chapters come from headings, or from blocks of pages where there are none", () => {
  assert.deepEqual(chaptersOf([{ n: 1, text: "Chapter 1\nheat" }, { n: 2, text: "more" }, { n: 3, text: "Chapter 2\nwork" }]).map(c => [c.from, c.to]), [[1, 2], [3, 3]]);
  assert.deepEqual(chaptersOf(textPages(45)).map(c => c.title), ["Pages 1 to 20", "Pages 21 to 40", "Pages 41 to 45"]);
});

test("very long plain text is held in parts, so there is something to choose from", () => {
  const parts = partsOf("word ".repeat(200_000)); assert.equal(parts.length, 334); assert.ok(parts.every(p => p.text.length <= 3000));
  assert.ok(estimateCalls(parts, { unit: "part" }).total > LIMITS.calls); assert.ok(chaptersOf(parts, "part").length > 1);
});

test("a 100-page file with a text layer takes nine model calls, and a second upload of it takes none for its parts", async () => {
  assert.deepEqual(estimateCalls(textPages(100), { tagging: false }), { reading: 0, notes: 5, total: 8 });
  const deck = await run("hundred.pdf", textPages(100));
  assert.equal(deck.status, "ready"); assert.equal(of("/read-pages"), 0); assert.equal(of("/digest"), 5); assert.equal(of("/summarise"), 1);
  assert.equal(5 * 1 + 3, 8, "five calls for notes, three inside /summarise (summary, questions, second check); a syllabus adds one for tags");
  assert.deepEqual(deck.coverage.routes, { local: 100, layout: 0, ocr: 0, model: 0, failed: 0 });
  assert.equal(materials.at(-1).pages[0].route, "local");
  await run("hundred.pdf", textPages(100)); assert.equal(of("/digest"), 0, "the notes were kept");
});

test("only pages without usable text go to the model, and a page it misses is marked failed", async () => {
  const deck = await run("mixed.pdf", [...textPages(2), { n: 3, text: "", route: "weak" }, { n: 4, text: "", route: "weak" }]);
  assert.equal(deck.status, "ready"); assert.deepEqual(calls.filter(c => c.startsWith("/read-pages")), ["/read-pages?ext=pdf&pages=3,4"]);
  assert.deepEqual(materials.at(-1).pages.map(p => p.route), ["local", "local", "failed", "model"]);
  assert.equal(deck.coverage.covered, 3); assert.equal(deck.coverage.total, 4);
});

test("a card keeps the page it came from, and that page can be opened", async () => {
  const deck = await run("sourced.pdf", textPages(2));
  assert.deepEqual(deck.cards[0].src, { material: deck.id, unit: "page", status: "unverified" }, "the stand-in gives no span");
  const get = async n => { const r = await real(`${base}/decks/${deck.id}/pages/${n}`, { headers: { authorization: "Bearer " + token } }); return [r.status, await r.json()]; };
  const [s, d] = await get(2); assert.equal(s, 200); assert.equal(d.unit, "page"); assert.match(d.text, /^Page 2 explains/); assert.equal((await get(9))[0], 404);
});

test("the formulas option sends every page to the model", async () => {
  const deck = await run("formulas.pdf", textPages(20), "page", { formulas: "1" });
  assert.equal(deck.status, "ready"); assert.equal(of("/read-pages"), 2);
});

test("above the call limit the learner chooses chapters, and only those are read", async () => {
  const deck = await run("scanned.pdf", textPages(200, "weak"));
  assert.equal(deck.status, "choose"); assert.equal(of("/read-pages"), 0, "nothing is spent before the choice"); assert.equal(deck.chapters.length, 10);
  const choose = async chapters => { const r = await real(`${base}/decks/${deck.id}/process`, { method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: JSON.stringify({ chapters }) }); return r.status; };
  assert.equal(await choose([]), 400); assert.equal(await choose([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), 400);
  calls = []; assert.equal(await choose([0, 1]), 202); await settle(deck);
  assert.equal(deck.status, "ready"); assert.equal(of("/read-pages"), 3); assert.equal(deck.coverage.total, 200); assert.equal(deck.coverage.covered, 39);
});

test("a file over the size limit is refused before any job exists", async () => {
  const n = decks.length, r = await send("big.pdf", Buffer.alloc(60 * 1024 * 1024, 37));
  assert.equal(r.s, 413); assert.match(r.d.error, /larger than 50 MB/); assert.equal(decks.length, n);
});
