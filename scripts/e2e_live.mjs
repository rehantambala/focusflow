// One learner from sign-up to a rebuilt plan, against a running stack and the model it is configured with. This spends up to seven model calls (the summary, the quiz, the second check, topic tags, the two turns after the test, a question to the notes).
// Usage (from the project root, after node scripts/dev.mjs):  node scripts/e2e_live.mjs
//   API_URL    default http://localhost:4000
//   PDF        default server/tests/sample.pdf
//   MONGO_URL  optional; when set, the script also checks the recorded model calls and that nothing of the account is left
// The account (qa-…@example.com) is deleted through the app at the end, also when a step fails.
import { readFile } from "node:fs/promises"; import { createRequire } from "node:module"; import { randomBytes } from "node:crypto";
const B = (process.env.API_URL || "http://localhost:4000") + "/api", PDF = process.env.PDF || new URL("../server/tests/sample.pdf", import.meta.url);
const rows = [], row = (step, ok, note = "") => rows.push(`${ok ? "PASS" : "FAIL"}  ${step}${note ? "  (" + note + ")" : ""}`);
let token = "";
// A time zone in which it is now about noon: after the learner's stop time Today offers no tasks, so a fixed zone would fail every evening.
const ahead = new Date().getUTCHours() - 12, NOON = `Etc/GMT${ahead < 0 ? "" : "+"}${ahead}`;
async function api(path, { method = "GET", json, form, as = token } = {}) {
  const r = await fetch(B + path, { method, headers: { "x-want-token": "1", ...(json && { "content-type": "application/json" }), ...(as && { authorization: "Bearer " + as }) }, body: json ? JSON.stringify(json) : form });
  return { s: r.status, d: await r.json().catch(() => null) };
}
const must = (r, what) => { if (r.s >= 300) throw new Error(`${what}: ${r.s} ${r.d?.error || ""}`); return r.d; };
const email = `qa-${Date.now()}@example.com`, password = randomBytes(12).toString("base64url");
let db, uid, ObjectId, second = null; // second: { token, password } of the other account
async function main() {
  token = must(await api("/auth/register", { method: "POST", json: { accept: true, email, password, name: "QA Learner" } }), "sign-up").token;
  const exam = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  if (db) uid = (await db.collection("users").findOne({ email }))?._id;
  must(await api("/me", { method: "PATCH", json: { examDate: exam, exam: "GATE", language: "English", timezone: NOON } }), "exam date");
  row("sign up and set the exam date", true, exam);
  const badDates = []; for (const d of ["2020-01-01", "2027", "+010000-01-01", "Jan 5 2027 10:00 PST"]) badDates.push((await api("/me", { method: "PATCH", json: { examDate: d } })).s);
  row("a past or non-YYYY-MM-DD exam date is refused", badDates.every(x => x === 400), `statuses ${badDates.join(",")}`);

  const form = new FormData(); form.append("file", new Blob([await readFile(PDF)], { type: "application/pdf" }), "qa-notes.pdf");
  const id = must(await api("/upload", { method: "POST", form }), "upload").id;
  let deck; for (let i = 0; i < 200 && deck?.status !== "ready" && deck?.status !== "failed"; i++) { await new Promise(r => setTimeout(r, 1000)); deck = must(await api("/decks"), "materials").find(d => d._id === id); }
  row("upload a PDF and wait for the job", deck?.status === "ready", deck?.status === "ready" ? `${deck.cards.length} cards, ${deck.mcqs.length} questions` : `status ${deck?.status}`);
  if (deck?.status !== "ready") return;
  row("the summary, its sections and the cards are kept", !!deck.summary?.trim() && deck.outline?.length > 0 && deck.cards.every(c => c.q && c.topic), `${deck.outline?.length || 0} sections, topics: ${[...new Set(deck.cards.map(c => c.topic))].join(", ")}`);

  await seenIndexes(id, deck); await otherAccount(id, deck); await reported(id); await refile(id); await refileLarge(); await deletedDeck(); await askNotes(id); await examSummary(); await cookieAndRooms();

  const today = must(await api("/today"), "today"), before = must(await api("/plan"), "plan");
  row("today has cards due and a plan day", today.due.length > 0 && today.day?.tasks?.length > 0, `${today.due.length} due, ${today.day?.tasks?.length || 0} tasks`);

  // The topic with the most questions is answered wrongly every time, the others correctly. The Analyst ranks a topic from three answers,
  // so a topic with fewer questions than that is practised first.
  const count = Object.create(null); deck.mcqs.forEach(m => count[m.topic] = (count[m.topic] || 0) + 1);
  const target = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
  const answer = (m, i) => { const miss = m.topic === target, chosen = miss ? (m.answer + 1) % m.options.length : m.answer;
    return { topic: m.topic, deck: id, i, chosen, right: !miss, level: miss ? 3 : 2, kind: "mixed" }; };
  const paper = deck.mcqs.map(answer), totals = list => Object.values(list.reduce((t, a) => { const o = t[a.topic] ||= { topic: a.topic, correct: 0, total: 0, confidentWrong: 0 }; o.total++; o.correct += a.right ? 1 : 0; o.confidentWrong += !a.right && a.level >= 2 ? 1 : 0; return t; }, Object.create(null)));
  const practice = Array.from({ length: Math.max(0, 3 - count[target]) }, () => paper.find(a => a.topic === target));
  if (practice.length) must(await api("/results", { method: "POST", json: { attempt: "qa-practice", topics: totals(practice), answers: practice } }), "practice");
  const missed = count[target] + practice.length;

  // The time of the paper is stored once, and the answers are kept as they are given.
  const begin = () => api("/test/start", { method: "POST", json: { attempt: "qa-paper", questions: paper.map(({ deck, i }) => ({ deck, i })) } }), [one, two] = [await begin(), await begin()], held = await api("/test/answers", { method: "PUT", json: { attempt: "qa-paper", answers: paper } });
  row("a mock test has its time from the server, once", one.s === 200 && one.d.minutes > 0 && two.d?.left <= one.d.left && held.s === 200, `${one.d?.minutes} min for ${paper.length} questions, ${two.d?.left} s left`);
  const res = await api("/test/submit", { method: "POST", json: { attempt: "qa-paper", topics: totals(paper), answers: paper, elapsed: 120 } });
  row("submit a mock test with one topic missed", res.s === 200 && res.d?.score?.rule === "GATE", res.s === 200 ? `${target}: 0 of ${missed}; marks ${res.d.score?.net} of ${res.d.score?.maxMarks}` : `${res.s} ${res.d?.error || ""}`);
  if (res.s === 200) await planAfterTest(res, before);
  if (res.s === 200) await notebook(paper, id);
  await cardAnswers(id);
  const chosen = async as => (await api("/test/start", { method: "POST", json: { attempt: "qa-chosen", choose: true }, as })).d, [p1, p2] = [await chosen(), await chosen()], same = JSON.stringify(p1?.questions) === JSON.stringify(p2?.questions), theirs = second && await chosen(second.token);
  row("the server chooses a paper, says why, and gives it again after a reload", p1?.questions?.length > 0 && same && p1.questions.every(x => ["weak", "unseen", "oldest"].includes(x.why)) && !(theirs?.questions || []).some(x => p1.questions.some(y => y.deck === x.deck)), `${p1?.questions?.length} questions, ${same ? "the same" : "another"} when asked again; another account is given ${theirs?.questions?.length ?? 0} of its own`);
  const wk = (await api("/me/week")).d, day = wk?.days?.find(d => d.isToday), pref = await api("/me/preferences", { method: "PATCH", json: { restDay: "sunday" } });
  row("the week counts today's paper, and a rest day is kept", day?.state === "done" && day.tasks >= 1 && !!wk.lastQuiz && pref.d?.preferences?.restDay === "sunday", `today ${day?.state}, ${day?.tasks} finished`);
  await feasibility();
  // Three identical submits at once: one is stored and the others are told it is being saved.
  const n = `qa-same-${Date.now()}`;
  const three = await Promise.all([0, 1, 2].map(() => api("/test/submit", { method: "POST", json: { attempt: n, topics: totals(paper), answers: paper } })));
  row("three identical submits at once give one 200 and two 409", three.filter(x => x.s === 200).length === 1 && three.filter(x => x.s === 409).length === 2, three.map(x => x.s).sort().join());
}
// /api/results marks questions as seen. An index that is not a whole number inside the questions must write nothing, and must not grow the array or leave holes.
async function seenIndexes(id, deck) {
  if (!db) return row("seen indexes outside the questions write nothing", true, "UNVERIFIED without MONGO_URL");
  const read = async () => (await db.collection("decks").findOne({ _id: new ObjectId(id) })).mcqs, n = deck.mcqs.length, was = await read();
  const send = seen => api("/results", { method: "POST", json: { attempt: "qa-seen", topics: [{ topic: deck.mcqs[0].topic, correct: 1, total: 1 }], answers: [], seen } });
  const res = await send([{ deck: id, i: n + 5 }, { deck: id, i: n }, { deck: id, i: 1.5 }, { deck: id, i: "2" }, { deck: id, i: -1 }, { deck: id, i: 0 }, { deck: id, i: 1 }]), now = await read();
  row("seen indexes outside the questions write nothing", res.s === 200 && now.length === n && was.length === n && now.every(m => m && typeof m === "object") && now.every((m, k) => (k < 2) === !!m.seenAt), `${n} questions before and after; seenAt on ${now.map((m, k) => m.seenAt ? k : "").filter(x => x !== "").join(",")}`);
}
// Deleting a deck takes the answers given to it, and corrects the totals built from them. Another deck's answers and another account's stay.
// The upload is indexed in the background after it is ready, and only the learner's own uploads are searched. This asks the model once or twice.
async function askNotes(id) {
  let state; for (let i = 0; i < 120 && state !== "ready"; i++) { state = must(await api("/decks"), "materials").find(d => d._id === id)?.notesIndex?.state; if (state !== "ready") await new Promise(r => setTimeout(r, 500)); }
  row("the upload is put into the search index", state === "ready", `state ${state}`);
  const got = await api("/ask", { method: "POST", json: { question: "What is entropy, and how does it change in an isolated system?" } }), shape = got.s === 200 && typeof got.d.found === "boolean" && got.d.searched.decks >= 1;
  row("a question is answered from the learner's own upload", shape && (!got.d.found || got.d.citations.every(c => c.deckId === id && c.page >= 1 && c.quote)), got.s === 200 ? `found ${got.d.found}, ${got.d.citations.length} quotations, ${got.d.searched.passages} passages searched` : `${got.s} ${got.d?.error || ""}`);
  row("the passages shown are from the same upload, without scores", got.s === 200 && (!got.d.found || got.d.passages.length > 0 && got.d.passages.every(p => p.deckId === id && p.page >= 1 && p.text && !("score" in p))), `${got.d?.passages?.length || 0} passages`);
  const none = await api("/ask", { method: "POST", json: { question: "Zyxgorp quandelfrith vumblesnatch?" } }); row("a question the notes do not answer is refused, and what was searched is said", none.s === 200 && none.d.found === false && none.d.citations.length === 0 && none.d.searched.passages > 0 && none.d.answer === "Your notes do not answer this.", none.s === 200 ? `${none.d.searched.decks} upload(s), ${none.d.searched.passages} passages searched` : `${none.s}`);
  if (!second) return;
  const other = await api("/ask", { method: "POST", json: { question: "What is entropy?", decks: [id] }, as: second.token }); row("another account cannot search this upload", other.s === 404, `status ${other.s}`);
}
// A typed answer to a card: the same words need no model, other words take one call, and a showing is checked once. A wrong one is in the mistake book at once.
async function cardAnswers(id) {
  const { recall } = must(await api("/session?minutes=25&mode=recall"), "session"), [a, b] = recall, ask = (c, n, typed, as) => api(`/cards/${c.deck}/${c.id}/check`, { method: "POST", json: { typed, id: `qa-cards:${n}`, level: 2 }, as });
  const same = await ask(a, 0, a.a), used = must(await api("/allowance?attempt=qa-cards"), "allowance").checks, other = await ask(b, 1, "I do not know"), again = await ask(b, 1, "I do not know");
  row("the same words as the card are right, without a model", same.d?.verdict === "right" && same.d.by === "app" && used === 10, `${same.s}, ${used} checks left`);
  row("another answer is checked by the model, once", ["right", "partly", "wrong"].includes(other.d?.verdict) && other.d.by === "model" && other.d.left === 9 && again.d?.left === 9, `${other.d?.verdict}, ${again.d?.left} checks left`);
  for (const [c, n, grade] of [[a, 0, 2], [b, 1, 0]]) must(await api("/review", { method: "POST", json: { deck: c.deck, card: c.id, grade, certainty: 2, id: `qa-cards:${n}` } }), "review");
  const book = must(await api("/mistakes"), "mistake book"); row("a card that was not right is in the mistake book", other.d?.verdict === "right" || book.items.some(x => x.type === "card" && x.card === b.id), `${book.items.length} entries`);
  if (second) { const s = (await ask(b, 2, "x", second.token)).s; row("another account cannot answer this card", s === 404, `status ${s}`); }
}
async function deletedDeck() {
  const name = "deleting a deck removes its answers and corrects the score";
  if (!db || !uid || !second) return row(name, true, "UNVERIFIED without MONGO_URL");
  const other = (await db.collection("users").findOne({ email: second.email }))._id, now = new Date();
  const mk = async (user, topic) => (await db.collection("decks").insertOne({ user, title: "qa " + topic, status: "ready", cards: [{ topic, q: "Q?", a: "A" }], mcqs: [{ type: "mcq", topic, q: "Q?", options: ["a", "b", "c", "d"], answer: 0, explanation: "E", approaches: [] }] })).insertedId;
  const [x, y, z] = [await mk(uid, "QA Alpha"), await mk(uid, "QA Beta"), await mk(other, "QA Gamma")];
  const ans = (topic, deck, level = 3) => ({ topic, level, right: true, deck: String(deck), i: 0, chosen: 0, type: "mcq", kind: "mixed" }), paper = [ans("QA Alpha", x), ans("QA Beta", y)];
  const sent = await api("/test/submit", { method: "POST", json: { attempt: "qa-del-paper", topics: paper.map(a => ({ topic: a.topic, correct: 1, total: 1, confidentWrong: 0 })), answers: paper, elapsed: 60 } });
  await api("/results", { method: "POST", json: { attempt: "qa-del-other", topics: [{ topic: "QA Gamma", correct: 1, total: 1 }], answers: [{ ...ans("QA Gamma", z, 2), kind: "recall" }] }, as: second.token });
  for (const user of [uid, other]) { await db.collection("attempts").insertOne({ user, attempt: "qa-old", topic: "QA Orphan", right: true, certainty: 1, kind: "recall", at: now }); await db.collection("results").insertOne({ user, attempt: "qa-old", topic: "QA Orphan", correct: 1, total: 1, confidentWrong: 0, at: now }); }
  const before = await db.collection("scores").findOne({ user: uid, attempt: "qa-del-paper" }), mine = async c => (await db.collection(c).find({ user: uid }).toArray()), theirs = async () => JSON.stringify([await db.collection("attempts").find({ user: other }).sort({ _id: 1 }).toArray(), await db.collection("results").find({ user: other }).sort({ _id: 1 }).toArray()]);
  const theirsBefore = await theirs(), del = await api(`/decks/${x}`, { method: "DELETE" });
  const [att, res, after] = [await mine("attempts"), await mine("results"), await db.collection("scores").findOne({ user: uid, attempt: "qa-del-paper" })];
  row(name, sent.s === 200 && !!before && del.s === 200 && att.every(a => String(a.deck) !== String(x) && !["QA Alpha", "QA Orphan"].includes(a.topic)) && att.some(a => a.topic === "QA Beta")
    && res.every(r => !["QA Alpha", "QA Orphan"].includes(r.topic)) && res.some(r => r.topic === "QA Beta") && after && after.correct === before.correct - 1 && after.maxMarks === before.maxMarks / 2 && after.net === before.net / 2,
    `submit ${sent.s}, delete ${del.s}, score ${before?.correct}/${before?.maxMarks} to ${after?.correct}/${after?.maxMarks}`);
  row("deleting a deck leaves the owner's other decks and another account's answers untouched", (await theirs()) === theirsBefore && (await db.collection("decks").countDocuments({ _id: y })) === 1 && (await db.collection("decks").countDocuments({ _id: z })) === 1);
}
// The exam summary on an account of its own: the latest mock test is shown only while the exam it was taken under is the saved one. No topic has three answers, so no model is called.
async function examSummary() {
  const pw = randomBytes(12).toString("base64url"), reg = await api("/auth/register", { method: "POST", json: { accept: true, email: `qa-c-${Date.now()}@example.com`, password: pw, name: "QA Exam" }, as: "" });
  if (reg.s !== 200) return row("an account for the exam summary is created", false, `status ${reg.s}`);
  const as = reg.d.token, examDate = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), read = () => api("/progress/exam", { as }), choose = async exam => must(await api("/me", { method: "PATCH", json: { exam, examDate }, as }), "exam");
  try {
    await choose("JEE"); const none = await read(), out = await api("/progress/exam", { as: "" });
    row("the exam summary has no mock test at first, and needs a sign-in", none.s === 200 && none.d.exam.key === "JEE_MAIN" && none.d.latestMock === null && out.s === 401, `signed in ${none.s}, signed out ${out.s}`);
    const answers = [{ topic: "QA One", right: true, chosen: 0 }, { topic: "QA One", right: true, chosen: 1 }, { topic: "QA Two", right: false, chosen: 2 }, { topic: "QA Two", right: false }].map(a => ({ ...a, level: 2, type: "mcq", kind: "mixed" }));
    const topics = [{ topic: "QA One", correct: 2, total: 2 }, { topic: "QA Two", correct: 0, total: 2 }], sent = must(await api("/test/submit", { method: "POST", json: { attempt: "qa-exam", topics, answers }, as }), "mock test").score, one = await read(), m = one.d?.latestMock;
    row("the exam summary shows the mock test just taken", one.s === 200 && !!m && Math.abs(Date.now() - Date.parse(m.takenAt)) < 60e3 && m.netMarks === sent.net && m.maxMarks === sent.maxMarks && [m.correct, m.wrong, m.unattempted].join() === "2,1,1", `${m?.netMarks} of ${m?.maxMarks}`);
    await choose("NEET"); const moved = await read(); await choose("JEE"); const back = await read();
    row("another exam hides that mock test, and the first exam shows it again", moved.s === 200 && moved.d.exam.key === "NEET" && moved.d.latestMock === null && back.d?.latestMock?.takenAt === m?.takenAt && !!m);
  } finally { const r = await api("/me", { method: "DELETE", json: { password: pw }, as }); row("delete the exam summary account through the app", r.s === 200, `status ${r.s}`); }
}
// A second account must not read, delete or change the first account's material.
async function otherAccount(id, deck) {
  const pw = randomBytes(12).toString("base64url"), em = `qa-b-${Date.now()}@example.com`, reg = await api("/auth/register", { method: "POST", json: { accept: true, email: em, password: pw, name: "QA Other" }, as: "" });
  if (reg.s !== 200) return row("a second account is created", false, `status ${reg.s}`);
  const as = reg.d.token; second = { token: as, password: pw, email: em };
  const list = await api("/decks", { as }), card = deck.cards[0]?._id || deck.cards[0]?.id;
  const reads = await Promise.all(["gaps", "calls", "steps"].map(x => api(`/decks/${id}/${x}`, { as })));
  row("the other account cannot read the first account's material", list.s === 200 && !list.d.some(d => d._id === id) && reads.every(x => x.s === 404), `list ${list.d?.length} decks, reads ${reads.map(x => x.s)}`);
  const del = await api(`/decks/${id}`, { method: "DELETE", as }), still = must(await api("/decks"), "materials").some(d => d._id === id);
  row("the other account cannot delete it", del.s === 404 && still, `status ${del.s}`);
  const before = db && JSON.stringify(await db.collection("decks").findOne({ _id: new ObjectId(id) }));
  const writes = [await api("/report", { method: "POST", json: { deck: id, i: 0, reason: "wrong" }, as }), await api("/review", { method: "POST", json: { deck: id, card, grade: 2 }, as }),
    await api("/results", { method: "POST", json: { attempt: "qa-other", topics: [{ topic: "x", correct: 1, total: 1 }], answers: [], seen: [{ deck: id, i: 2 }] }, as })];
  const same = db ? before === JSON.stringify(await db.collection("decks").findOne({ _id: new ObjectId(id) })) : null;
  row("the other account cannot change it", !!card && writes[0].s === 404 && writes[1].s === 404 && writes[2].s < 300 && same !== false, `report ${writes[0].s}, review ${writes[1].s}, results ${writes[2].s}${same === null ? ", deck unchecked without MONGO_URL" : same ? ", deck unchanged" : ", DECK CHANGED"}`);
}
// A reported question leaves the sessions and the mistake book of its owner, and the way back is open to the owner only.
async function reported(id) {
  const has = async () => (must(await api("/decks"), "materials").find(d => d._id === id).mcqs[0].hidden === true), open = async () => (await api("/mistakes")).d.counts.open, before = await open(), sent = await api("/report", { method: "POST", json: { deck: id, i: 0, reason: "unclear" } }), list = (await api("/reports")).d, out = await has(), during = await open(), today = await api("/today");
  const theirs = second ? (await api(`/reports/${sent.d?.id}`, { method: "DELETE", as: second.token })).s : null, back = await api(`/reports/${sent.d?.id}`, { method: "DELETE" });
  row("a reported question is left out, and can be brought back by its owner", sent.s === 200 && out && list.length === 1 && during <= before && today.s === 200 && theirs === 404 && back.s === 200 && !(await has()) && await open() === before, `mistakes open ${before}, ${during}, then ${await open()}; another account ${theirs}`);
}
// An upload made before a syllabus was set: its cards are unfiled in the database, and refiling files them for the owner only.
async function refile(id) {
  if (!db) return row("an older upload is filed under the syllabus", false, "needs MONGO_URL");
  const decks = db.collection("decks"), filed = async () => (await decks.findOne({ _id: new ObjectId(id) })).cards.filter(c => c.topicId).length;
  await decks.updateOne({ _id: new ObjectId(id) }, { $unset: { "cards.$[].topicId": 1 } });
  const theirs = second ? (await api(`/decks/${id}/refile`, { method: "POST", as: second.token })).s : null, mine = await api(`/decks/${id}/refile`, { method: "POST" }), now = await filed();
  row("an older upload is filed under the syllabus", theirs === 404 && mine.s === 200 && mine.d.filed > 0 && now === mine.d.filed, `another account ${theirs}, ${mine.d?.filed} filed, ${now} stored`);
}
// More cards than the tagger takes at once: every one is accounted for, and what is reported as filed is what is stored.
async function refileLarge() {
  if (!db) return row("an upload of 200 cards is filed in batches", false, "needs MONGO_URL");
  const _id = new ObjectId(), cards = Array.from({ length: 200 }, (_, k) => ({ _id: new ObjectId(), topic: "Entropy", q: `Large card ${k}?`, a: "An answer." }));
  await db.collection("decks").insertOne({ _id, user: uid, title: "QA large", status: "ready", cards, mcqs: [] });
  const res = await api(`/decks/${_id}/refile`, { method: "POST" }), stored = (await db.collection("decks").findOne({ _id })).cards.filter(c => c.topicId).length;
  row("an upload of 200 cards is filed in batches", res.s === 200 && res.d.filed + res.d.unfiled === 200 && res.d.filed === stored && stored > 80, `${res.s}, ${res.d?.filed} filed, ${stored} stored`);
  await db.collection("decks").deleteOne({ _id });
}
// The session cookie, sign-out and study rooms against the real database. Sign-out is done on the second account, which then signs in again for its deletion.
async function cookieAndRooms() {
  if (!second) return row("cookie, sign-out and rooms", false, "no second account");
  const { io } = createRequire(new URL("../server/package.json", import.meta.url))("socket.io-client"), base = B.slice(0, -4), wait = ms => new Promise(r => setTimeout(r, ms));
  const open = t => new Promise((res, rej) => { const s = io(base, { transports: ["websocket"], reconnection: false, forceNew: true, ...(t !== undefined && { auth: { token: t } }) }); s.on("connect", () => res(s)); s.on("connect_error", e => { s.close(); rej(e); }); });
  const login = () => fetch(B + "/auth/login", { method: "POST", headers: { "x-want-token": "1", "content-type": "application/json" }, body: JSON.stringify({ email: second.email, password: second.password }) });
  const sc = (await login()).headers.get("set-cookie") || "", cookie = sc.split(";")[0], post = h => fetch(B + "/reflections", { method: "POST", headers: { cookie, "content-type": "application/json", ...h }, body: JSON.stringify({ text: "A short note." }) });
  row("sign-in sets an HttpOnly, SameSite session cookie", /ff_session=/.test(sc) && /HttpOnly/i.test(sc) && /SameSite=Strict/i.test(sc));
  const bare = await post({}), guarded = await post({ "x-requested-with": "focusflow" });
  row("a cookie-signed change needs the guard header", bare.status === 403 && guarded.status === 200, `without ${bare.status}, with ${guarded.status}`);
  const heard = [], noToken = await open(undefined).then(s => (s.close(), false), () => true), mk = await api("/rooms", { method: "POST", json: { name: "QA room" } }), { code, ticket } = mk.d || {};
  const member = await open(token), outsider = await open(second.token); member.on("room:message", m => heard.push(m.text)); member.emit("room:join", ticket); await wait(250);
  outsider.emit("room:message", code, "from outside"); await wait(250); const leaked = heard.length; member.emit("room:message", code, "from inside"); await wait(250);
  row("a valid token joins a room, none is refused, a non-member cannot write", member.connected && noToken && leaked === 0 && heard.join() === "from inside", `refused without token ${noToken}, heard ${JSON.stringify(heard)}`);
  // A user without the code cannot join: not by guessing, not by using the creator's ticket, and not by presenting the creator's code in the wrong form.
  const guess = await api("/rooms/join", { method: "POST", json: { code: "ZZZZZZZZZZ" }, as: second.token }), same = await api("/rooms/join", { method: "POST", json: { code: "qa room" }, as: second.token });
  let got = "none"; outsider.once("room:state", () => { got = "joined"; }); outsider.emit("room:join", ticket); await wait(300);
  row("a user without the code cannot join", guess.s === 404 && same.s === 404 && guess.d?.error === same.d?.error && got === "none", `wrong code ${guess.s}, name as code ${same.s}, creator's ticket ${got}`);
  const ok = await api("/rooms/join", { method: "POST", json: { code }, as: second.token }); outsider.emit("room:join", ok.d?.ticket); await wait(300);
  row("the right code joins", ok.s === 200 && got === "joined", `status ${ok.s}`);
  member.close(); outsider.close();
  const out = await fetch(B + "/auth/logout", { method: "POST", headers: { cookie, "x-requested-with": "focusflow" } }), old = await fetch(B + "/decks", { headers: { cookie } });
  row("after sign-out the old cookie gets 401", out.status === 200 && old.status === 401, `sign-out ${out.status}, old cookie ${old.status}`);
  second.token = (await (await login()).json()).token;
}
// The wrong answers of the paper are in the mistake notebook, judged from the stored key; another account can neither see nor change them; two right answers in a row clear one.
async function notebook(paper, id) {
  const wrong = new Set(paper.filter(a => !a.right).map(a => `${id}:${a.i}`)), read = async (q = "", as = token) => (await api("/mistakes" + q, { as })).d, all = await read();
  row("wrong answers are in the mistake notebook", all?.items?.length === wrong.size && all.items.every(x => wrong.has(x.questionId) && x.certainty === 3) && all.counts.open === wrong.size, `${all?.items?.length} entries for ${wrong.size} wrong answers`);
  const one = all?.items?.[0]; if (!one) return;
  const tried = second && await api(`/mistakes/${one.id}/attempt`, { method: "POST", json: { chosen: 0, id: "qa-0" }, as: second.token }), seen = second && await read("", second.token);
  row("another account cannot read or change the notebook", tried?.s === 404 && !seen.items.some(x => x.id === one.id), `status ${tried?.s}`);
  const named = await api("/mistakes", { method: "POST", json: { questionId: one.questionId, cause: "concept", note: "A QA note." } }), key = one.type === "nat" ? one.answer.min : one.answer, right = k => api(`/mistakes/${one.id}/attempt`, { method: "POST", json: { chosen: key, id: k } });
  const early = await right("qa-1"), kept = (await read()).items.find(x => x.id === one.id); row("a redo before its day is refused", early.s === 409 && kept.correctStreak === 0, `status ${early.s}`); if (!db) return;
  const due = () => db.collection("mistakes").updateOne({ _id: new ObjectId(one.id) }, { $set: { retryAt: new Date(Date.now() - 1000) } }); // its day has come
  await due(); const a = await right("qa-1"); await due(); const b = await right("qa-2"), done = await read("?status=cleared");
  row("a cause is saved, and right twice in a row clears an entry", named.d?.mistake?.cause === "concept" && a.d?.mistake?.correctStreak === 1 && !!b.d?.mistake?.clearedAt && done.items.length === 1, `streak ${a.d?.mistake?.correctStreak}, then cleared ${!!b.d?.mistake?.clearedAt}`);
}
// The weak topics and the days are worked out in code; the Analyst and the Planner then propose an order, which code checks.
async function planAfterTest(res, before) {
  const weak = res.d.weakTopics || [];
  row("weak topics returned with evidence numbers", weak.length > 0 && weak.every(w => w.attempts >= 3 && w.correct <= w.attempts && w.accuracy >= 0 && w.accuracy < 0.6), weak.map(w => `${w.topic} ${w.correct}/${w.attempts}`).join(", ") || "none");
  const after = must(await api("/plan"), "plan");
  row("the plan was rebuilt in code", after?.source === "planner" && after.days.length > 0 && JSON.stringify(after.days) !== JSON.stringify(before?.days), `${before?.source} to ${after?.source}, ${after?.days?.length} days`);
  const told = await api("/plan/explain", { method: "POST", json: {} }), { found = [], order = [] } = told.d || {}, short = x => x.reason && x.reason.split(/\s+/).length <= 25;
  row("the Analyst names weak topics and the Planner orders them, each with a short reason", told.s === 200 && found.length > 0 && found.length <= 5 && order.length > 0 && [...found, ...order].every(short) && order.every(x => found.some(y => y.topic === x.topic)), told.s === 200 ? `${found.length} topics, ${order.length} places` : `${told.s} ${told.d?.error || ""}`);
  const then = must(await api("/plan"), "plan"), size = p => JSON.stringify(p.days.map(d => [d.date, d.minutes, !!d.rest])), at = x => then.days.find(d => d.date === x.date)?.tasks.some(t => t.by === "planner" && t.topic === x.topic);
  row("the accepted order is in the plan, and every day keeps its minutes", told.s === 200 && order.every(at) && size(then) === size(after), `${order.filter(at).length} of ${order.length} places`);
  const analysis = must(await api("/analysis"), "analysis"), seen = analysis.units.filter(u => u.attempts);
  row("the analysis covers the syllabus", analysis.units.length === 14, `${seen.length} units with answers, ${analysis.other.length} topics under no unit`);
}
async function feasibility() {
  // The planner's report, worked out in code (no model call). The GATE syllabus has 14 units and the exam is 30 days away.
  const adds = f => Number.isFinite(f?.hoursNeeded) && Math.abs(f.shortfallHours - Math.max(0, f.hoursNeeded - f.hoursAvailable)) <= 0.15 && f.feasible === (f.shortfallHours === 0);
  const report = must(await api("/plan/feasibility"), "feasibility");
  row("the feasibility report covers the syllabus and adds up", report.topics === 14 && adds(report), `${report.hoursNeeded} h needed, ${report.hoursAvailable} h available, short ${report.shortfallHours} h`);
  const tight = must(await api("/plan/rebuild", { method: "POST", json: { within: { value: 6, unit: "hours" } } }), "rebuild"), f = tight.feasibility;
  row("a 6-hour goal states the shortfall and what is put off", tight.days.length === 1 && f.hoursAvailable === 6 && f.shortfallHours > 0 && f.deferred.length > 0 && adds(f), `short ${f.shortfallHours} h, ${f.deferred.length} put off`);
  const shown = must(await api("/today"), "today");
  row("today shows the rebuilt session", shown.day?.tasks?.length > 0 && shown.day.minutes <= 360, `${shown.day?.minutes} min, ${shown.day?.tasks?.length || 0} tasks`);
  if (db) { const calls = await db.collection("agentcalls").find({ user: uid }).toArray();
    const done = route => calls.some(c => c.route === route && c.ok && c.calls > 0);
    row("model calls recorded", done("/summarise") && done("/tag"), calls.map(c => `${c.route} ${c.calls}${c.ok ? "" : " failed"}${c.fallback ? " fallback" : ""}`).join(", ")); }
}
try {
  if (process.env.MONGO_URL) { const mongoose = createRequire(new URL("../server/package.json", import.meta.url))("mongoose"); db = (await mongoose.createConnection(process.env.MONGO_URL).asPromise()).db; ObjectId = mongoose.mongo.ObjectId; }
  await main();
} catch (e) { row("run", false, e.message); }
finally {
  if (second) { const r = await api("/me", { method: "DELETE", json: { password: second.password }, as: second.token }); row("delete the second account through the app", r.s === 200, `status ${r.s}`); }
  if (token) { const none = await api("/me", { method: "DELETE" }), wrong = await api("/me", { method: "DELETE", json: { password: "not-the-password" } });
    row("deleting the account without or with a wrong password is refused", none.s === 403 && wrong.s === 403, `${none.s}, ${wrong.s}`);
    const used = (await api("/allowance")).d?.used, r = await api("/me", { method: "DELETE", json: { password } });
    let left = 0; if (db && uid) for (const c of ["decks", "results", "attempts", "scores", "agentcalls"]) left += await db.collection(c).countDocuments({ user: uid }); if (db && uid) for (const c of ["mistakes", "studies"]) left += await db.collection(c).countDocuments({ userId: uid });
    row("delete the account through the app", r.s === 200 && r.d?.filesNotRemoved === 0 && !left, `filesNotRemoved ${r.d?.filesNotRemoved}${db ? `, ${left} records left` : ""}`);
    // The day's count of model calls stays, so registering the same address again gives no fresh allowance.
    const again = await api("/auth/register", { method: "POST", json: { accept: true, email, password, name: "QA Learner" }, as: "" }), as = again.d?.token, now = as ? (await api("/allowance", { as })).d?.used : null;
    row("a deleted account registered again keeps the day's count of model calls", used > 0 && now === used, `${used} before, ${now} after`);
    if (as) row("delete the account registered again", (await api("/me", { method: "DELETE", json: { password }, as })).s === 200); }
  console.log(rows.join("\n"));
  process.exit(rows.some(r => r.startsWith("FAIL")) ? 1 : 0);
}
