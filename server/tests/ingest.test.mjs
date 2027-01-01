// Upload rules and the path from a file to cards, with the database and the agents replaced by stand-ins.
import { standInCounters } from "./counters.mjs";
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { LIMITS, checkFile, chunkPages, chaptersOf, estimateCalls, groupChunks, partsOf, gapCost, accountOf, unreadReason, plainWhy } from "../intake/ingest.js";

const DEFAULT_GROUP = LIMITS.groupChars, DEFAULT_CARDS = LIMITS.cardsPerCall; LIMITS.groupChars = 120_000; // the size the figures in these tests were worked out with; the settings test below uses the defaults
const UID = "b".repeat(24), UPLOADS = new URL("../.test-uploads-ingest", import.meta.url).pathname;
const pageText = n => `Page ${n} explains one idea in thermodynamics. `.repeat(55); // about 2,500 characters
const textPages = (n, route = "local") => Array.from({ length: n }, (_, i) => ({ n: i + 1, text: route === "weak" ? "" : pageText(i + 1), route }));
const q = v => ({ select() { return this; }, sort() { return this; }, lean: () => Promise.resolve(v), then: (ok, no) => Promise.resolve(v).then(ok, no) });

let base, server, app, token, decks = [], materials = [], notes = new Map(), calls = [], extracted, real;
before(async () => {
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", GROUP_CHARS: "120000", JWT_SECRET: "test-secret-".repeat(4), UPLOAD_DIR: UPLOADS });
  app = await import("../index.js"); server = app.server; const mongoose = (await import("mongoose")).default;
  Object.defineProperty(mongoose.connection, "readyState", { get: () => 1 });
  const me = { _id: UID, id: UID, tokenVersion: 0, exam: "Other", language: "English", plan: { source: "planner", builtOn: "2999-01-01", days: [] }, save: async () => {} };
  app.User.findById = () => q(me); standInCounters(app.Allowance);
  app.Deck.countDocuments = async () => decks.length;
  app.Deck.find = () => q([]);
  app.Deck.create = async d => { const deck = { ...d, _id: { getTimestamp: () => new Date() }, id: String(decks.length + 1).padStart(24, "0"), chapters: [], save: async () => {} }; decks.push(deck); return deck; };
  app.Deck.findOne = f => (f.fileHash ? q(null) : Promise.resolve(decks.find(d => d.id === String(f._id)) || null));
  app.Material.updateOne = async (f, u) => { materials = materials.filter(m => m.deck !== f.deck).concat({ deck: f.deck, ...structuredClone(u.$set) }); };
  app.Material.findOne = f => q(materials.find(m => m.deck === f.deck) || null);
  app.ChunkNote.find = f => q(f.hash.$in.filter(h => notes.has(h)).map(h => ({ hash: h, notes: notes.get(h) })));
  app.ChunkNote.updateOne = async (f, u) => { notes.set(f.hash, u.$set.notes); };
  app.ChunkNote.findOne = f => q(notes.has(f.hash) ? { hash: f.hash, notes: notes.get(f.hash) } : null); app.Report.find = () => q([]);
  app.AgentCall.findOne = () => ({ sort: () => q(null) }); app.AgentCall.find = () => q([]); app.AgentCall.create = async () => ({});
  token = app.issue({ cookie() {} }, { id: UID, tokenVersion: 0 }).token;
  real = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    const u = new URL(url); if (u.port !== "8001") return real(url, o);
    calls.push(u.pathname + u.search);
    const reply = (b, status = 200) => new Response(JSON.stringify(b), { status });
    if (u.pathname === "/health") return reply({ ok: true, tagBatch: 80 });
    if (u.pathname === "/extract") { readers.push(o.headers["x-account"]); await held; }
    if (u.pathname === "/extract") return reply(u.searchParams.get("every") === "true" ? { ...extracted, pages: extracted.pages.map(p => ({ ...p, route: "weak" })) } : extracted); // the agents service marks every page for the model when asked
    if (u.pathname === "/read-pages") { const wanted = u.searchParams.get("pages").split(",").map(Number); return reply({ pages: wanted.filter(n => n !== 3).map(n => ({ n, text: pageText(n) })) }); }
    if (u.pathname === "/digest") return reply({ chunks: JSON.parse(o.body).chunks.map(c => ({ id: c.id, notes: "Notes on part " + c.id })) });
    if (u.pathname === "/summarise") { const b = JSON.parse(o.body); summarised.push(b); const bad = outcomes[b.text.match(/\[Page (\d+)\]/)?.[1]];
      if (bad) return new Response(JSON.stringify({ detail: "The model failed." }), { status: { timeout: 504, 429: 429 }[bad] || 502, headers: { "x-agent-call": JSON.stringify({ calls: 1, attempts: [{ seconds: bad === "timeout" ? 90 : 1, outcome: bad, model: "main" }] }) } });
      if (failGroup && summarised.length === failGroup) return reply({ detail: "The model failed." }, 502);
      return reply({ summary: "s" + summarised.length, outline: [], mcqs: [{ type: "mcq", topic: "Heat", q: "m" + summarised.length, options: ["a", "b", "c", "d"], answer: 0 }], cards: [{ topic: "Heat", q: "a" + summarised.length + "?", a: "b" }], covered: 1, total: 1 }); }
    if (u.pathname === "/check") return reply({ mcqs: JSON.parse(o.body).mcqs, solver: { checked: JSON.parse(o.body).mcqs.length, dropped: 0 } });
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
const otherPerson = (t, id = "c".repeat(24)) => { const mine = token; token = app.issue({ cookie() {} }, { id, tokenVersion: 0 }).token; t.after(() => { token = mine; }); }; // the limit on uploads is for each person
let readers = [], held = null; // the account named with each file sent to be read, and what keeps the reader busy
let summarised = [], failGroup = 0, outcomes = {}; // outcomes: how the model fails for the group that starts at each page

test("the name and the first bytes must agree, and old Office formats are refused with advice", () => {
  assert.equal(checkFile("a.doc", Buffer.from("x")).error, "Save the file as .docx, .pptx or .xlsx and upload it again.");
  assert.equal(checkFile("a.PPT", Buffer.from("x")).error, "Save the file as .docx, .pptx or .xlsx and upload it again.");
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
  const parts = partsOf("word ".repeat(280_000)); assert.equal(parts.length, 467); // 1.4 million characters: twelve groups, more than the call cap assert.ok(parts.every(p => p.text.length <= 3000));
  assert.ok(estimateCalls(parts, { unit: "part" }).total > LIMITS.calls); assert.ok(chaptersOf(parts, "part").length > 1);
});

test("filing under topics is counted as one call for each batch of cards", () => {
  for (const [cards, batches] of [[79, 1], [80, 1], [81, 2], [200, 3]]) assert.equal(estimateCalls(textPages(20), { tagBatch: 80, cards }).total, 3 + batches, String(cards));
  assert.equal(estimateCalls(textPages(20), { tagBatch: 80, cards: 200, tagging: false }).total, 3);
});

test("model calls with stand-in agents: 20 text pages take four, 100 take eight, and each group is two calls, the Summariser and the Quiz agent", async () => {
  // two calls for each group of up to 120,000 characters, in one request to the agents service; one second check for every question; one call for tags
  assert.deepEqual(estimateCalls(textPages(20)), { reading: 0, groups: 1, total: 4 });
  assert.deepEqual(estimateCalls(textPages(100)), { reading: 0, groups: 3, total: 8 });
  summarised = []; let deck = await run("twenty.pdf", textPages(20));
  assert.equal(deck.status, "ready"); assert.equal(of("/summarise"), 1); assert.equal(of("/check"), 1); assert.equal(of("/digest"), 0);
  assert.equal(summarised[0].check, false, "the check is shared, not made inside /summarise"); assert.equal(summarised[0].cards, LIMITS.cardsPerCall);
  summarised = []; deck = await run("hundred.pdf", textPages(100));
  assert.equal(deck.status, "ready"); assert.equal(of("/read-pages"), 0); assert.equal(of("/summarise"), 3); assert.equal(of("/check"), 1); assert.equal(of("/digest"), 0);
  assert.equal(calls.length - of("/jobs") - of("/extract"), 4, "three requests of two calls and one check; a syllabus adds one call for tags (eight calls in all)");
  assert.deepEqual(deck.cards.map(c => c.q), ["a1?", "a2?", "a3?"]); assert.equal(deck.mcqs.length, 3); assert.deepEqual(deck.progress, { done: 3, of: 3 });
  assert.deepEqual(deck.coverage.routes, { local: 100, layout: 0, ocr: 0, model: 0, failed: 0 });
  assert.equal(materials.at(-1).pages[0].route, "local");
});

test("a group that fails leaves the finished groups shown, and trying again writes only the groups not done", async () => {
  summarised = []; failGroup = 2;
  const deck = await run("halfway.pdf", textPages(100).map(p => ({ ...p, text: p.text + " Halfway." })));
  assert.equal(deck.status, "ready"); assert.equal(deck.progress.done, 2); assert.equal(deck.progress.of, 3);
  assert.deepEqual(deck.progress.failed.map(f => [f.group, f.error]), [[2, "The model was not available."]]); assert.ok(deck.progress.failed[0].from > 1 && deck.progress.failed[0].chars > 50_000);
  assert.deepEqual(deck.cards.map(c => c.q), ["a1?", "a3?"], "the group after it was still written"); assert.equal(of("/check"), 1);
  failGroup = 0; calls = [];
  const r = await real(`${base}/decks/${deck.id}/retry`, { method: "POST", headers: { authorization: "Bearer " + token } });
  assert.equal(r.status, 202, await r.text());
  for (let i = 0; i < 100 && deck.progress?.done !== 3; i++) await new Promise(res => setTimeout(res, 30));
  assert.equal(of("/summarise"), 1, "the finished groups were kept"); assert.deepEqual(deck.progress, { done: 3, of: 3 }); assert.equal(deck.cards.length, 3);
});

test("in a 300-page file every group finishes or fails with its own reason, and the file is never lost", async t => {
  otherPerson(t);
  const pages = textPages(300).map(p => ({ ...p, text: p.text + " Long file." })), firsts = groupChunks(chunkPages(pages)).map(g => g.from); assert.equal(firsts.length, 7);
  summarised = []; outcomes = { [firsts[0]]: "503", [firsts[2]]: "429", [firsts[4]]: "503", [firsts[5]]: "no connection" }; // the first group fails too
  const deck = await run("three-hundred.pdf", pages);
  assert.equal(deck.status, "ready"); assert.equal(of("/summarise"), 7, "every group was tried"); assert.equal(deck.progress.done, 3); assert.equal(deck.cards.length, 3);
  assert.deepEqual(deck.progress.failed.map(f => [f.group, f.from, f.error]), [[1, firsts[0], "The model was not available."], [3, firsts[2], "The model refused the request for now."], [5, firsts[4], "The model was not available."], [6, firsts[5], "The study agents could not be reached."]]);
  const again = async () => { calls = []; const r = await real(`${base}/decks/${deck.id}/retry`, { method: "POST", headers: { authorization: "Bearer " + token } }); assert.equal(r.status, 202, await r.text()); };
  const ended = async want => { for (let i = 0; i < 150 && !(of("/summarise") === want && of("/check")); i++) await new Promise(res => setTimeout(res, 30)); await new Promise(res => setTimeout(res, 60)); };
  outcomes = { [firsts[4]]: "503" }; await again(); await ended(4);
  assert.equal(of("/summarise"), 4, "only the failed groups"); assert.equal(deck.status, "ready"); assert.deepEqual([deck.progress.done, deck.progress.failed.map(f => f.group)], [6, [5]]);
  outcomes = {}; await again(); await ended(1);
  assert.equal(of("/summarise"), 1); assert.deepEqual(deck.progress, { done: 7, of: 7 }); assert.equal(deck.cards.length, 7);
});

test("when every group fails the file is kept, with a reason for each, and can be tried again", async t => {
  otherPerson(t);
  const pages = textPages(100).map(p => ({ ...p, text: p.text + " All fail." })), firsts = groupChunks(chunkPages(pages)).map(g => g.from);
  outcomes = Object.fromEntries(firsts.map(n => [n, "503"])); let deck = await run("all-fail.pdf", pages);
  assert.equal(deck.status, "failed"); assert.equal(deck.failure.cause, "busy"); assert.equal(deck.progress.done, 0); assert.equal(deck.progress.failed.length, 3); assert.ok(deck.fileKey && materials.some(m => m.deck === deck.id));
  outcomes = {}; calls = []; const r = await real(`${base}/decks/${deck.id}/retry`, { method: "POST", headers: { authorization: "Bearer " + token } }); assert.equal(r.status, 202);
  for (let i = 0; i < 100 && deck.progress?.done !== 3; i++) await new Promise(res => setTimeout(res, 30)); assert.equal(deck.status, "ready"); assert.deepEqual(deck.progress, { done: 3, of: 3 });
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

test("ten groups, the check and the tags are the most one upload may use", () => {
  assert.equal(LIMITS.calls, 22); const was = LIMITS.groupChars; LIMITS.groupChars = DEFAULT_GROUP;
  try { const of = n => estimateCalls(Array.from({ length: n * 3 }, (_, i) => ({ n: i + 1, text: "x".repeat(11_900), route: "local" }))); assert.deepEqual([of(10).groups, of(10).total], [10, 22]); assert.ok(of(11).total > LIMITS.calls); }
  finally { LIMITS.groupChars = was; }
});

test("a file over the size limit is refused before any job exists", async () => {
  const n = decks.length, r = await send("big.pdf", Buffer.alloc(60 * 1024 * 1024, 37));
  assert.equal(r.s, 413); assert.match(r.d.error, /larger than 50 MB/); assert.equal(decks.length, n);
});

test("group size and cards per call are settings, and the starting values keep a 300,000-character file within the call limit", () => {
  assert.equal(DEFAULT_GROUP, 40_000); assert.equal(DEFAULT_CARDS, 8);
  const pages = Array.from({ length: 180 }, (_, i) => ({ n: i + 1, text: "x".repeat(1670) + ` ${i}`, route: "local" })); // about the size of the measured dissertation
  const was = LIMITS.groupChars; LIMITS.groupChars = DEFAULT_GROUP;
  try { const need = estimateCalls(pages); assert.ok(groupChunks(chunkPages(pages)).every(g => g.text.length <= DEFAULT_GROUP)); assert.ok(need.groups > 3 && need.total <= LIMITS.calls, JSON.stringify(need)); }
  finally { LIMITS.groupChars = was; }
});

test("reading only the pages that were not read costs the reading calls, the groups holding them and one check", () => {
  const pages = textPages(40).map(p => ([4, 8, 30].includes(p.n) ? { n: p.n, text: "", route: "failed", why: "x" } : p));
  const cost = gapCost(pages); assert.deepEqual(cost.pages, [4, 8, 30]); assert.equal(cost.reading, 1); assert.ok(cost.groups >= 1 && cost.groups <= 3); assert.equal(cost.total, 1 + 2 * cost.groups + 1);
  assert.deepEqual(gapCost(textPages(5)), { pages: [], reading: 0, groups: 0, total: 0 });
});
test("the pages by method and the unreadable pages must add up to the file's total, or the code stops", () => {
  const pages = [...textPages(5), { n: 6, text: "", route: "failed" }, { n: 7, text: "t", route: "ocr" }], a = accountOf(pages, 7, "page");
  assert.equal(Object.values(a.routes).reduce((n, v) => n + v, 0) + a.left, a.total); assert.equal(a.covered, 6);
  assert.throws(() => accountOf(pages, 6, "page"), /do not add up/); assert.throws(() => accountOf([...pages, { n: 8, text: "t", route: "mystery" }], 8, "page"), /do not add up/);
});

test("two files of one person are sent to the reader together, under one account key that is not the person's id", async t => {
  otherPerson(t); extracted = { unit: "page", pages: textPages(1) }; readers = []; let free; held = new Promise(r => (free = r)); t.after(() => { free(); held = null; });
  const jobs = []; for (const n of ["one", "two"]) { assert.equal((await send(n + ".pdf", "%PDF-1.7 slot " + n)).s, 202); jobs.push(decks.at(-1)); }
  for (let i = 0; i < 50 && readers.length < 2; i++) await new Promise(r => setTimeout(r, 10));
  assert.equal(readers.length, 2, "both are with the reader at once, so the agents service has to share its places out"); assert.match(readers[0] || "", /^[0-9a-f]{32}$/); assert.equal(readers[0], readers[1]);
  assert.ok(!readers[0].includes("c".repeat(24))); free(); for (const d of jobs) await settle(d);
  token = app.issue({ cookie() {} }, { id: "d".repeat(24), tokenVersion: 0 }).token; assert.equal((await send("three.pdf", "%PDF-1.7 slot three")).s, 202); await settle(decks.at(-1)); assert.notEqual(readers[2], readers[0], "another person has another key");
});

test("a file of which no page could be read says so with the reason, and never that it has too little text", async t => {
  otherPerson(t, "d".repeat(24));
  const failed = (why, n = 32) => Array.from({ length: n }, (_, i) => ({ n: i + 1, text: "", route: "failed", why })), told = [], to = app.io.to;
  app.io.to = () => ({ emit: (_, e) => { if (e.stage === "failed") told.push(e.error); } });
  try {
    for (const [why, says] of [["it holds a picture of 62 megapixels; the limit is 50", /pictures are too large/], ["needed too much memory", /too much memory/], ["took longer than 30 seconds", /too long to read/],
      ["not reached within the 300-second limit for one upload", /too long to read/], ["stopped the reader (exit 139)", /could not be read\. Save it again/]]) {
      const deck = await run(`${why.slice(0, 12).replace(/\W/g, "")}.pdf`, failed(why)); assert.equal(deck.status, "failed", why); assert.equal(of("/read-pages") + of("/summarise"), 0);
      assert.match(told.at(-1), /^That file could not be read/); assert.match(told.at(-1), says); assert.doesNotMatch(told.at(-1), /too little text/);
    }
    await run("short.pdf", [{ n: 1, text: "Short.", route: "local" }, { n: 2, text: "", route: "failed", why: "needed too much memory" }]); assert.match(told.at(-1), /too little text/); assert.equal(told.length, 6);
  } finally { app.io.to = to; }
  assert.match(unreadReason([...failed("took longer than 30 seconds", 9), ...failed("needed too much memory", 2)]), /too long to read/, "the reason most pages give");
  assert.equal(unreadReason([{ n: 1, text: "", route: "local", blank: true }]), null, "a blank page has not failed");
});

test("how the reader ended is kept with the page and never shown to the learner", () => {
  const why = "stopped the reader [reader: exit 137, no signal; last line: memory guard: 1300 megapixels, too much memory]", pages = [{ n: 1, text: "", route: "failed", why }];
  assert.equal(accountOf(pages, 1, "page").reasons[0].why, "stopped the reader"); assert.equal(plainWhy("stopped the reader (exit 139)"), "stopped the reader", "pages stored before this");
  assert.match(unreadReason(pages), /could not be read\. Save it again/, "the detail does not choose the message"); assert.equal(plainWhy(undefined), undefined);
  assert.equal(plainWhy("needed too much memory [reader: exit -9, signal SIGKILL; last line: none]"), "needed too much memory");
});
