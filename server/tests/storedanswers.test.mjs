// Stored answers: how many one account may keep, and that what is counted by the database is what counting every row gave. Real routes and a temporary MongoDB.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs"; import { analyse } from "../study/analyst.js"; import { answersToDrop } from "../study/answers.js";
process.env.MAX_STORED_ANSWERS = "250"; let app, person, call, stop, mongoose; const DAY = 864e5;
before(async () => { if (!skip) ({ app, person, call, stop, mongoose } = await start("stored", 27100 + (process.pid % 90))); }); after(() => stop?.());
const answers = (n, more = {}) => Array.from({ length: n }, () => ({ topic: "Heat", level: 2, right: true, kind: "recall", ...more }));
const TOPICS = ["Heat", "heat ", "Waves", "Optics", "__proto__"], pick = (l, i) => l[i % l.length];
const fill = async (uid, n, now = Date.now()) => { await app.Attempt.insertMany(Array.from({ length: n }, (_, i) => ({ user: uid, attempt: "p" + (i % 9), topic: pick(TOPICS, i), deck: pick(["d1", "d2", "", undefined], i), qIndex: i, right: i % 3 === 0, certainty: i % 4, errorType: i % 5 ? undefined : pick(["slip", "misread"], i), kind: i % 2 ? "mixed" : "recall", outcome: i % 3 ? "wrong" : "correct", marks: 1, penalty: 0, at: new Date(now - (i % 70) * DAY) })));
  await app.Result.insertMany(Array.from({ length: 60 }, (_, i) => ({ user: uid, attempt: "p" + (i % 9) + (i > 44 ? "x" + i : ""), topic: pick(TOPICS, i), correct: i % 4, total: 4, confidentWrong: i % 2, at: new Date(now - i * DAY - 36e5) })), { ordered: false }).catch(() => {}); };

test("an account keeps so many answers; the next write is refused with 409 and stores nothing, and a repeat is still answered", { skip }, async () => {
  const who = await person({ examDate: new Date(Date.now() + 30 * DAY) }), deck = await app.Deck.create({ user: who.id, title: "N", status: "ready", cards: [], mcqs: [{ topic: "Heat", q: "one", options: ["a", "b"], answer: 0 }] });
  const send = (k, n) => call(who, "POST", "/results", { attempt: k, topics: [{ topic: "Heat", correct: n, total: n }], answers: answers(n) });
  assert.equal((await send("a1", 200)).s, 200); const over = await send("a2", 60); assert.equal(over.s, 409); assert.equal(over.d.code, "full"); assert.match(over.d.error, /limit of 250 stored answers/);
  assert.equal(await app.Attempt.countDocuments({ user: who.id }), 200); assert.equal(await app.Result.countDocuments({ user: who.id }), 1, "no part of it was stored");
  assert.equal((await send("a3", 50)).s, 200); assert.equal((await send("a1", 200)).d.duplicate, true, "a paper that is already there is not refused");
  const one = await call(who, "POST", "/answers", { attempt: "a4", deck: deck.id, i: 0, chosen: 0, level: 2 }); assert.deepEqual([one.s, one.d.code], [409, "full"]);
  const paper = await call(who, "POST", "/test/submit", { attempt: "a5", topics: [], answers: answers(1) }); assert.deepEqual([paper.s, paper.d.code], [409, "full"]); assert.equal(await app.Score.countDocuments({ user: who.id }), 0);
  assert.equal(await app.Attempt.countDocuments({ user: who.id }), 250); assert.equal((await call(await person(), "POST", "/results", { attempt: "b1", topics: [], answers: answers(5) })).s, 200, "another account is not affected");
});
test("totals without answers are held to the same limit", { skip }, async () => {
  const who = await person(); await app.Result.insertMany(Array.from({ length: 250 }, (_, i) => ({ user: who.id, attempt: "r" + i, topic: "Heat", correct: 1, total: 1, at: new Date(Date.now() - 2 * DAY) })));
  assert.equal((await call(who, "POST", "/results", { attempt: "more", topics: [{ topic: "Heat", correct: 1, total: 1 }], answers: [] })).s, 409);
});

const rowsRead = async work => { const seen = []; mongoose.set("debug", (c, m, f) => seen.push([c, m, f])); try { await work(); } finally { mongoose.set("debug", false); } return seen.filter(([c, m, f]) => ["attempts", "results"].includes(c) && m === "find" && Object.keys(f).join() === "user"); };
test("progress, calibration and the analysis are counted by the database and give the same figures as before", { skip }, async () => {
  const who = await person(), other = await person(), now = Date.now(); await fill(who.id, 240, now); await fill(other.id, 40, now);
  const raw = await app.Attempt.find({ user: who.id }).sort("_id").lean(), totals = await app.Result.find({ user: who.id }).lean(); let got;
  assert.deepEqual(await rowsRead(async () => { got = await Promise.all(["/progress", "/calibration", "/analysis", "/mistakes/topics"].map(p => call(who, "GET", p))); }), [], "no route reads every row"); const [progress, calibration, analysis, tags] = got.map(x => x.d);
  const by = new Map(); for (const x of totals) { const o = by.get(x.topic) || { topic: x.topic, correct: 0, total: 0, confidentWrong: 0, last: null, weeks: Array.from({ length: 8 }, () => ({ correct: 0, total: 0 })) }; by.set(x.topic, o); o.correct += x.correct; o.total += x.total; o.confidentWrong += x.confidentWrong; if (!o.last || x.at > o.last) o.last = x.at; const w = Math.floor((now - +x.at) / (7 * DAY)); if (w >= 0 && w < 8) { o.weeks[w].correct += x.correct; o.weeks[w].total += x.total; } }
  assert.ok(by.size > 3); assert.deepEqual(progress, JSON.parse(JSON.stringify([...by.values()].sort((a, b) => a.topic.localeCompare(b.topic)))));
  assert.deepEqual(calibration, [1, 2, 3].map(level => { const l = raw.filter(x => x.certainty === level); return { level, n: l.length, right: l.filter(x => x.right).length }; }));
  const want = analyse(raw, new Date(now)), plainOf = t => ({ id: t.id, attempts: t.attempts, correct: t.correct, confidentErrors: t.confidentErrors, mistakes: t.mistakes, accuracy: t.accuracy });
  assert.deepEqual(analysis.other.map(plainOf), want.topics); assert.deepEqual(analysis.weak.map(t => t.topic), want.weak.map(t => t.id)); assert.deepEqual(tags.map(t => t.mistakes), want.topics.filter(t => Object.keys(t.mistakes).length).map(t => t.mistakes));
});
test("deleting an upload reads only the answers it touches, and removes and corrects the same rows", { skip }, async () => {
  const who = await person(); await fill(who.id, 200); const user = new mongoose.Types.ObjectId(who.id); await app.Score.create({ user, attempt: "p1", rule: "GATE" });
  const [attempts, results, scores] = await Promise.all([app.Attempt, app.Result, app.Score].map(M => M.find({ user }).lean())), key = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.map(x => JSON.stringify(x)).sort()]));
  for (const legacy of [true, false]) { let out; assert.deepEqual(await rowsRead(async () => { out = await app.removeAnswers(user, "d1", { apply: false, legacy }); }), []); const want = answersToDrop({ deck: "d1", attempts, results, scores, decks: [], legacy }); assert.ok(want.attempts.length > 20); assert.deepEqual(key(out), key(want)); }
});
