// Handwritten notes: the model reads every page, pictures included, and no card is written until the learner has checked each page. The agents service is a stand-in.
import test, { before, after, beforeEach } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs"; import { correctedPage, problemOf, accountOf } from "../intake/ingest.js";
let t, real, calls = [], reading, given, n = 0; const PORT = 29100 + (process.pid % 400), LONG = "The relation is in 1NF when every value is atomic. ".repeat(6);
before(async () => { if (skip) return; t = await start("hand", PORT, { AGENTS_URL: "http://127.0.0.1:8001" }); real = globalThis.fetch;
  globalThis.fetch = async (url, o) => { const u = new URL(url); if (u.port !== "8001") return real(url, o); if (u.pathname.startsWith("/jobs")) return new Response("{}");
    const reply = b => new Response(JSON.stringify(b), { headers: { "x-agent-call": JSON.stringify({ calls: u.pathname === "/summarise" ? 2 : 1, model: "main" }) } }), json = ["/extract", "/read-pages", "/page-picture"].includes(u.pathname) ? null : JSON.parse(o.body); calls.push({ path: u.pathname, q: u.searchParams, body: json });
    if (u.pathname === "/extract") return reply({ unit: "page", pages: structuredClone(given), routes: {} });
    if (u.pathname === "/read-pages") return typeof reading === "number" ? new Response(JSON.stringify({ detail: "no" }), { status: reading, headers: { "x-agent-call": JSON.stringify({ calls: 1, attempts: [{ seconds: 1, outcome: String(reading), model: "main" }] }) } })
      : reply({ pages: u.searchParams.get("pages").split(",").map(Number).filter(k => reading[k]).map(k => ({ n: k, text: reading[k] })) });
    if (u.pathname === "/page-picture") return new Response(new Uint8Array([0xff, 0xd8, 0xff, 1]), { headers: { "content-type": "image/jpeg" } });
    if (u.pathname === "/summarise") { const quote = "An index lookup takes O(log n) time"; return reply({ summary: "s", outline: [], cards: [{ topic: "Indexes", q: "How long does a lookup take?", a: "O(log n)", page: 1, quote }], mcqs: [], covered: 1, total: 1 }); }
    return reply({}); }; });
after(async () => { if (skip) return; globalThis.fetch = real; await t.stop(); });
beforeEach(() => { calls = []; given = [{ n: 1, text: "Olloy n", held: "ocr", route: "weak", confidence: .97 }]; reading = { 1: LONG + "An index lookup takes O(log m) time." }; });
const ended = async id => { for (let i = 0; i < 400; i++) { const d = !t.app.running.has(String(id)) && await t.app.Deck.findById(id).lean(); if (d && d.status !== "stored") return d; await new Promise(r => setTimeout(r, 25)); } throw new Error("still running"); };
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const send = async (who, name, fields = { handwritten: "1" }, bytes) => { const fd = new FormData(); fd.append("file", new Blob([bytes || (name.endsWith("png") ? new Uint8Array([...PNG, ++n]) : `%PDF-1.7 ${++n}`)]), name); for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  const r = await fetch(t.base + "/upload", { method: "POST", headers: { authorization: "Bearer " + who.token }, body: fd }); return { s: r.status, d: await r.json() }; };
const upload = async (...a) => ended((await send(...a)).d.id), made = path => calls.filter(c => c.path === path);
const yes = async (who, d) => { assert.equal(d.status, "confirm"); assert.equal((await t.call(who, "POST", `/decks/${d._id}/every`, { every: true })).s, 202); return ended(d._id); };

test("a picture is read by the model, waits for the check, and its cards, quotations and stored text use the corrected words", { skip }, async () => {
  const who = await t.person(); let d = await upload(who, "page.png"); assert.equal(made("/extract")[0].q.get("every"), "true", "the choice reaches a picture"); assert.equal(d.ask.calls, d.ask.without + 1);
  d = await yes(who, d); assert.equal(made("/read-pages").length, 1); assert.equal(d.status, "check"); assert.equal(made("/summarise").length, 0, "no card is written before the check"); assert.equal(d.cards.length, 0);
  const url = `/decks/${d._id}`, held = await t.call(who, "GET", url + "/check"); assert.deepEqual(held.d.pages, [{ n: 1, checked: false, problem: null }]);
  assert.equal((await t.call(who, "POST", url + "/check")).s, 409, "a page not yet checked stops it");
  const text = LONG + "An index lookup takes O(log n) time."; assert.equal((await t.call(who, "PUT", url + "/check", { page: 1, text })).s, 200);
  assert.equal((await t.call(who, "GET", url + "/check")).d.pages[0].checked, true, "the place is kept"); assert.equal((await t.call(who, "GET", url + "/pages/1")).d.text, text);
  assert.equal((await t.call(who, "POST", url + "/check")).s, 202); d = await ended(d._id); assert.equal(d.status, "ready");
  assert.ok(made("/summarise")[0].body.text.includes("O(log n)") && !made("/summarise")[0].body.text.includes("O(log m)")); assert.equal(d.cards[0].src.quote, "An index lookup takes O(log n) time"); assert.equal(d.cards[0].src.page, 1);
  assert.equal((await t.app.Material.findOne({ deck: String(d._id) }).lean()).pages[0].text, text, "the search index is made from this text"); assert.equal(made("/read-pages").length, 1, "the picture is read once");
  assert.equal((await t.call(who, "GET", url + "/check")).s, 409); });

test("dark, blank, unreadable and unanswered pages each say so, and the local reading is not used in their place", { skip }, async () => {
  const who = await t.person(); given = [{ n: 1, text: "x", held: "ocr", route: "weak" }, { n: 2, text: "guess", held: "ocr", route: "weak", look: "dark" }, { n: 3, text: "", route: "local", blank: true }, { n: 4, text: "guess", held: "local", route: "weak" }]; reading = { 1: LONG };
  let d = await yes(who, await upload(who, "notes.pdf")); const url = `/decks/${d._id}`; assert.deepEqual((await t.call(who, "GET", url + "/check")).d.pages.map(p => p.problem), [null, "dark", "blank", "unread"]);
  const kept = (await t.app.Material.findOne({ deck: String(d._id) }).lean()).pages; assert.deepEqual(kept.map(p => p.text), [LONG.trim(), "", "", ""]);
  for (const [page, text] of [[1, LONG], [2, "Second normal form removes partial dependency."], [3, ""], [4, ""]]) assert.equal((await t.call(who, "PUT", url + "/check", { page, text })).s, 200);
  assert.equal((await t.call(who, "POST", url + "/check")).s, 202); d = await ended(d._id); assert.equal(d.status, "ready"); assert.deepEqual([d.coverage.routes.model, d.coverage.routes.typed, d.coverage.routes.failed, d.coverage.routes.local], [1, 1, 1, 1]);
  // Asking for the page that failed reads it again, and the new text is checked as well.
  given = [{ n: 4, text: "guess", held: "local", route: "weak" }]; reading = { 4: "Third normal form removes transitive dependency." }; calls = [];
  assert.equal((await t.call(who, "POST", url + "/retry")).s, 202); d = await ended(d._id); assert.equal(d.status, "check"); assert.deepEqual(made("/read-pages").map(c => c.q.get("pages")), ["4"]); assert.deepEqual((await t.call(who, "GET", url + "/check")).d.pages.map(p => p.checked), [true, true, true, false]); });

test("when the model does not answer, some pages say so and a file with nothing read can be tried again", { skip }, async () => {
  const who = await t.person(); reading = 503; const d = await yes(who, await upload(who, "page.png")); assert.equal(d.status, "failed"); assert.equal(d.failure.cause, "busy");
  assert.equal(problemOf({ text: "", route: "failed", why: "the model was not available" }), "later"); });

test("a corrected page keeps its number and loses what came from the first reading", () => {
  const p = { n: 3, text: "iNF", route: "model", headings: [{ level: 1, title: "iNF" }], confidence: .9 }; assert.deepEqual(correctedPage(p, "1NF\r\n"), { n: 3, text: "1NF", route: "model", confidence: .9, checked: true }); assert.deepEqual(correctedPage(p, "iNF").headings, p.headings);
  assert.equal(correctedPage(p, "  ").route, "failed"); assert.equal(correctedPage({ n: 1, text: "", route: "failed", why: "x" }, "a\u0000b").text, "ab"); assert.doesNotThrow(() => accountOf([correctedPage({ n: 1, text: "", route: "local", blank: true }, "words")], 1, "page")); });

test("without the choice nothing waits, and the same file can be handed over again as handwriting", { skip }, async () => {
  const who = await t.person(), bytes = new Uint8Array([...PNG, 200, ++n]); given = [{ n: 1, text: LONG, route: "ocr" }]; const d = await upload(who, "a.png", {}, bytes); assert.equal(d.status, "ready"); assert.equal(made("/extract")[0].q.get("every"), null);
  assert.equal((await send(who, "a.png", {}, bytes)).d.duplicate, true); assert.equal((await ended((await send(who, "a.png", { handwritten: "1" }, bytes)).d.id)).status, "check"); });

test("another account gets 404 on every new route, and what is sent is checked", { skip }, async () => {
  const who = await t.person(), other = await t.person(), d = await yes(who, await upload(who, "page.png")), url = `/decks/${d._id}`;
  for (const [m, path, body] of [["GET", "/check"], ["PUT", "/check", { page: 1, text: "mine" }], ["POST", "/check"], ["GET", "/pages/1/picture"]]) { assert.equal((await t.call(other, m, url + path, body)).s, 404, `${m} ${path}`); assert.equal((await t.call(null, m, url + path, body)).s, 401, `${m} ${path}`); }
  for (const body of [{ page: 1 }, { page: "1", text: "a" }, { page: 1, text: { $gt: "" } }, { page: 1, text: "a".repeat(20001) }]) assert.equal((await t.call(who, "PUT", url + "/check", body)).s, 400); assert.equal((await t.call(who, "PUT", url + "/check", { page: 9, text: "a" })).s, 404);
  assert.equal((await t.call(who, "PUT", url + "/check", { page: 1, text: "too short" })).s, 200); assert.equal((await t.call(who, "POST", url + "/check")).s, 400);
  const r = await fetch(t.base + url + "/pages/1/picture", { headers: { authorization: "Bearer " + who.token } }); assert.equal(r.status, 200); assert.match(r.headers.get("content-type"), /image\/jpeg/); assert.equal(r.headers.get("cache-control"), "no-store"); assert.equal((await t.call(who, "GET", url + "/pages/7/picture")).s, 404); });

test("handwriting cannot go on with the local reading, and a file already waiting with one can be given to the model", { skip }, async () => {
  const who = await t.person(), other = await t.person(); let d = await upload(who, "page.png"); const url = `/decks/${d._id}`;
  assert.equal((await t.call(who, "POST", url + "/every", { every: false })).s, 400); assert.equal((await t.app.Deck.findById(d._id)).status, "confirm", "it still waits for the answer");
  // As it was left before this rule: the local text, checked by the learner.
  await t.app.Deck.updateOne({ _id: d._id }, { $set: { status: "check", everyPage: false, agreed: false }, $unset: { ask: 1 } });
  await t.app.Material.updateOne({ deck: String(d._id) }, { $set: { pages: [{ n: 1, text: "Olloy n", route: "ocr", checked: true }, { n: 2, text: "us bumorpor", route: "ocr" }] } });
  assert.equal((await t.call(who, "GET", url + "/check")).d.rereadCalls, 1); assert.equal((await t.call(other, "POST", url + "/every", { every: true })).s, 404);
  reading = { 1: LONG, 2: "Second page. " + LONG }; calls = []; assert.equal((await t.call(who, "POST", url + "/every", { every: true })).s, 202); d = await ended(d._id);
  assert.equal(d.status, "check"); assert.deepEqual(made("/read-pages").map(c => c.q.get("pages")), ["1,2"]); assert.equal(made("/summarise").length, 0);
  const now = (await t.app.Material.findOne({ deck: String(d._id) }).lean()).pages; assert.deepEqual(now.map(p => [p.route, !!p.checked, p.text]), [["model", false, LONG.trim()], ["model", false, ("Second page. " + LONG).trim()]]);
  assert.equal((await t.call(who, "GET", url + "/check")).d.rereadCalls, undefined); assert.equal((await t.call(who, "POST", url + "/every", { every: true })).s, 409, "once the model has read it, there is nothing to ask for"); });

test("every remaining page can be used at once as the model read it, and never text from the simple reader", { skip }, async () => {
  const who = await t.person(), other = await t.person(); given = [1, 2, 3].map(k => ({ n: k, text: "guess", held: "ocr", route: "weak" })); reading = { 1: LONG, 2: "An index lookup takes O(log n) time." };
  let d = await yes(who, await upload(who, "notes.pdf")); const url = `/decks/${d._id}`; assert.deepEqual((await t.call(who, "GET", url + "/check")).d.pages.map(p => !!p.empty), [false, false, true]); assert.equal((await t.call(who, "PUT", url + "/check", { page: 1, text: LONG + "Corrected." })).s, 200);
  assert.equal((await t.call(other, "PUT", url + "/check", { rest: true })).s, 404); assert.equal((await t.call(null, "PUT", url + "/check", { rest: true })).s, 401); assert.equal((await t.call(who, "PUT", url + "/check", { rest: "yes" })).s, 400);
  const rest = await t.call(who, "PUT", url + "/check", { rest: true }); assert.deepEqual([rest.s, rest.d.pages], [200, 2]); const kept = (await t.app.Material.findOne({ deck: String(d._id) }).lean()).pages; assert.ok(kept[0].text.endsWith("Corrected."), "a page already checked stays as it is"); assert.deepEqual(kept.map(p => [p.checked, p.route]), [[true, "model"], [true, "model"], [true, "failed"]]);
  assert.equal((await t.call(who, "POST", url + "/check")).s, 202); d = await ended(d._id); assert.equal(d.status, "ready"); assert.equal((await t.call(who, "PUT", url + "/check", { rest: true })).s, 409, "nothing waits any more");
  given = [1].map(k => ({ n: k, text: "guess", held: "ocr", route: "weak" })); reading = { 1: LONG }; const two = await yes(who, await upload(who, "more.pdf")); await t.app.Material.updateOne({ deck: String(two._id) }, { $set: { "pages.0.route": "ocr" } });
  assert.equal((await t.call(who, "PUT", `/decks/${two._id}/check`, { rest: true })).s, 409); assert.equal((await t.app.Material.findOne({ deck: String(two._id) }).lean()).pages[0].checked, undefined); });
