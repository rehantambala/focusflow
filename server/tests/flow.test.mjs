// The ten steps of the brief, in order, for one learner: the real routes, a temporary MongoDB, a stand-in for the agents service and a stand-in for the bucket.
// Each step starts from what the step before it left. docs/BRIEF.md names this test. No model is called and no request leaves this computer.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import http from "node:http"; import { readFile } from "node:fs/promises";
import { skip, start } from "./mongo.mjs"; import { bucket } from "./bucket.mjs"; import { addDays } from "../study/planday.js";
const TOPICS = ["Entropy", "Enthalpy", "Equilibrium"], sent = [], jobs = []; let s, b3, stub, who, today, deck, tested, code, pdf;
const crew = { summary: "Key points of the notes.", outline: [{ heading: "Thermodynamics", points: ["Entropy never decreases."] }], tree: [{ title: "Thermodynamics", children: TOPICS.map(title => ({ title, children: [] })) }], prequestions: [], covered: 100, total: 100,
  cards: TOPICS.flatMap(topic => [1, 2].map(n => ({ topic, q: `${topic}, card ${n}?`, a: "An answer." }))), mcqs: TOPICS.flatMap(topic => [1, 2, 3].map(n => ({ type: "mcq", topic, q: `${topic}, question ${n}?`, options: ["a", "b", "c", "d"], answer: 0, explanation: "Because.", approaches: [] }))) };
const replies = { "/health": () => ({ ok: true, key: true, model: "stand-in", tagBatch: 80 }), "/extract": () => ({ pages: [{ n: 1, text: "Entropy of an isolated system never decreases. ".repeat(20), route: "local" }], weak: 0, empty: 0, chapters: [], seconds: 0 }), "/summarise": () => crew, "/check": b => ({ mcqs: b.mcqs }),
  "/explain-plan": b => ({ found: b.weakTopics.map(t => ({ id: t.id, reason: `${t.correct} of ${t.attempts} answers were right.` })), order: [{ id: b.weakTopics[0].id, date: b.days.at(-1).date, reason: "It needs a day of its own." }] }) };
before(async () => { if (skip) return; pdf = await readFile(new URL("./sample.pdf", import.meta.url)); b3 = await bucket("ff-flow");
  stub = http.createServer((q, r) => { const parts = []; q.on("data", c => parts.push(c)); q.on("end", () => { const path = q.url.split("?")[0], raw = Buffer.concat(parts).toString(); sent.push({ path, raw }); const out = replies[path]?.(raw.startsWith("{") ? JSON.parse(raw) : {});
    r.writeHead(out ? 200 : 404, { "content-type": "application/json", "x-agent-call": JSON.stringify({ calls: 1, retries: 0, model: "stand-in" }) }); r.end(JSON.stringify(out || {})); }); });
  await new Promise(r => stub.listen(0, "127.0.0.1", r)); s = await start("flow", 0, { ...b3.settings, AGENTS_URL: `http://127.0.0.1:${stub.address().port}`, OPEN_EXAMS: "University semester,GATE" }); });
after(async () => { if (skip) return; await s.stop(); stub.closeAllConnections(); stub.close(); b3.stop(); });
const call = (...a) => s.call(who, ...a), ok = r => { assert.equal(r.s, 200, JSON.stringify(r.d)); return r.d; }, asked = path => sent.filter(x => x.path === path).length, sizes = p => p.days.map(d => [d.date, d.minutes, !!d.rest]);

test("the flow of the brief, from sign-in to a new timetable", { skip }, async t => {
  // A step that fails ends the flow: what follows would have nothing to start from.
  const step = async (name, f) => { let bad; await t.test(name, async () => { try { await f(); } catch (e) { bad = e; throw e; } }); if (bad) throw new Error(`stopped at ${name}`); };
  await step("1. the learner signs in and sets the exam date", async () => {
    const email = "qa-flow@example.com", password = "a long enough passphrase 27", post = (path, json) => fetch(s.base + path, { method: "POST", headers: { "content-type": "application/json", "x-want-token": "1" }, body: JSON.stringify(json) });
    assert.equal((await post("/auth/register", { email, password, accept: true })).status, 200); const r = await post("/auth/login", { email, password }); assert.equal(r.status, 200); who = { token: (await r.json()).token };
    who.id = String((await s.app.User.findOne({ email }))._id); const ahead = new Date().getUTCHours() - 12; ok(await call("PATCH", "/me", { exam: "University semester", timezone: `Etc/GMT${ahead < 0 ? "" : "+"}${ahead}` }));
    today = ok(await call("GET", "/me/week")).today; ok(await call("PATCH", "/me", { examDate: addDays(today, 30) })); assert.equal((await s.app.User.findById(who.id)).examDate.toISOString().slice(0, 10), addDays(today, 30));
  });
  await step("2. the learner uploads notes", async () => {
    const io = s.app.io, to = io.to.bind(io); io.to = room => ({ emit: (name, x) => { if (name === "job") jobs.push(x.stage); return to(room).emit(name, x); } });
    const form = new FormData(); form.append("file", new Blob([pdf], { type: "application/pdf" }), "notes.pdf"); const r = await fetch(s.base + "/upload", { method: "POST", headers: { authorization: "Bearer " + who.token }, body: form }); assert.equal(r.status, 202); deck = (await r.json()).id;
  });
  await step("3. the server stores the file and runs a job", async () => {
    let d; for (let i = 0; i < 200 && (!["ready", "failed"].includes(d?.status) || s.app.running.has(deck)); i++) { await new Promise(r => setTimeout(r, 50)); d = await s.app.Deck.findById(deck).lean(); } assert.equal(d.status, "ready", JSON.stringify(d.failure));
    assert.ok(d.fileKey.startsWith(`${who.id}/`)); assert.ok(b3.objects.get(d.fileKey).equals(pdf)); assert.ok(jobs.includes("reading")); assert.equal(asked("/extract"), 1);
  });
  await step("4. the Summariser's key points are kept", async () => { assert.equal(asked("/summarise"), 1); assert.match(sent.find(x => x.path === "/summarise").raw, /isolated system/); const d = await s.app.Deck.findById(deck).lean(); assert.equal(d.summary, crew.summary); assert.equal(d.outline[0].heading, "Thermodynamics"); assert.equal(d.tree[0].children.length, 3); });
  await step("5. the Quiz agent's cards and questions are kept", async () => { const d = await s.app.Deck.findById(deck).lean(); assert.equal(d.cards.length, 6); assert.equal(d.mcqs.length, 9); assert.ok(d.cards.every(c => c.q && c.a && TOPICS.includes(c.topic))); });
  await step("6. the content is in MongoDB, the file in the bucket, and the learner gets both back", async () => { const [d] = ok(await call("GET", "/decks")); assert.equal(d._id, deck); assert.equal(d.summary, crew.summary); assert.equal((await s.app.Material.findOne({ deck }).lean()).pages.length, 1); assert.equal(ok(await call("GET", "/me/export")).files[0].size, pdf.length); });
  await step("7. the day's plan is shown", async () => { const d = ok(await call("GET", "/today")); assert.equal(d.source, "starter"); assert.equal(d.day.date, today); assert.ok(d.day.tasks.length > 0 && d.day.tasks.every(x => TOPICS.includes(x.topic) || x.kind === "test")); assert.ok(d.due.length > 0, "cards are due"); });
  await step("8. the learner studies a card and takes a mock test", async () => {
    const [due] = ok(await call("GET", "/today")).due, was = (await s.app.Deck.findById(deck).lean()).cards.map(c => String(c.fsrs?.due || c.due || "")); const r = await call("POST", "/review", { deck: due.deck, card: due.id, id: "flow-card", grade: 3 }); assert.ok(r.s < 300, JSON.stringify([r, due]));
    assert.notDeepEqual((await s.app.Deck.findById(deck).lean()).cards.map(c => String(c.fsrs?.due || c.due || "")), was, "the card has a new date");
    const answers = crew.mcqs.map((m, i) => ({ topic: m.topic, deck, i, chosen: m.topic === "Entropy" ? 1 : 0, level: 2, kind: "mixed" })); ok(await call("POST", "/test/start", { attempt: "flow-test", questions: answers.map(({ deck, i }) => ({ deck, i })) }));
    tested = ok(await call("POST", "/test/submit", { attempt: "flow-test", topics: [], answers })); assert.equal(tested.score.correct, 6); assert.equal(tested.score.wrong, 3); assert.equal(asked("/explain-plan"), 0, "the marks wait for no model");
  });
  await step("9. the Analyst finds the weak topic", async () => {
    assert.deepEqual(tested.weakTopics.map(w => w.topic), ["Entropy"]); code = ok(await call("GET", "/plan")); assert.equal(code.source, "planner"); tested.agreed = ok(await call("POST", "/plan/explain", { attempt: "flow-test" }));
    assert.equal(asked("/explain-plan"), 1); assert.deepEqual(tested.agreed.found.map(x => [x.topic, x.reason]), [["Entropy", "0 of 3 answers were right."]]);
  });
  await step("10. the Planner's order is in the saved timetable, and the code's limits hold", async () => {
    const p = ok(await call("GET", "/plan")), [o] = tested.agreed.order, [first] = p.days.find(d => d.date === o.date).tasks; assert.deepEqual([first.topic, first.by, first.reason], ["Entropy", "planner", "It needs a day of its own."]);
    assert.deepEqual(sizes(p), sizes(code)); assert.ok(p.days.every(d => d.date <= addDays(today, 30))); assert.deepEqual((await s.app.User.findById(who.id).lean()).plan.days.map(d => d.tasks.map(x => x.topic)), p.days.map(d => d.tasks.map(x => x.topic)));
  });
});

test("docs/BRIEF.md has a row for each part of the brief, and every file it names exists", async () => {
  const root = new URL("../../", import.meta.url), text = await readFile(new URL("docs/BRIEF.md", root), "utf8"), rows = text.split("\n").filter(l => /^\| [FUS]\d+ \|/.test(l)).map(l => l.split("|").slice(1, -1).map(x => x.trim()));
  assert.deepEqual(rows.map(r => r[0]), [...Array.from({ length: 10 }, (_, i) => `F${i + 1}`), "U1", "U2", ...Array.from({ length: 10 }, (_, i) => `S${i + 1}`)]);
  for (const r of rows) { assert.match(r[4], /^(done|done but not tested live|not built)( \(.+\))?$/, r[0]); if (!r[4].startsWith("not built")) for (const cell of [r[2], r[3]]) assert.match(cell, /`[^`]+`/, r[0]); }
  for (const [, file] of text.matchAll(/`([a-z]+\/[^` ]+)`/g)) await readFile(new URL(file, root));
});
