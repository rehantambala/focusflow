import fs from "fs"; import { io } from "socket.io-client";
const B = "http://127.0.0.1:4000", log = []; let fail = 0;
const ok = (step, name, cond, extra = "") => { log.push(`${cond ? "PASS" : "FAIL"}  ${step}  ${name}${extra ? "  (" + extra + ")" : ""}`); if (!cond) fail++; };
const J = async (p, o = {}, t) => { const r = await fetch(B + "/api" + p, { ...o, headers: { ...(o.json ? { "content-type": "application/json" } : {}), ...(t ? { authorization: "Bearer " + t } : {}), ...(o.headers || {}) }, body: o.json ? JSON.stringify(o.json) : o.body }); return { s: r.status, d: await r.json().catch(() => null) }; };
process.on("uncaughtException", e => { console.log(log.join("\n")); console.log("CRASH", e.message); process.exit(1); });
const email = `t${Date.now()}@example.com`;
// 1
let r = await J("/auth/register", { method: "POST", json: { email, password: "correct horse", name: "Asha Reddy" } }); const tok = r.d.token; ok("1", "register returns a token", r.s === 200 && !!tok);
r = await J("/auth/login", { method: "POST", json: { email, password: "wrong password" } }); ok("1", "wrong password is refused", r.s === 401);
r = await J("/auth/login", { method: "POST", json: { email, password: "correct horse" } }); ok("1", "login works", r.s === 200);
const exam = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
r = await J("/me", { method: "PATCH", json: { examDate: "2020-01-01" } }, tok); ok("1", "a past exam date is refused", r.s === 400);
for (const bad of ["2027", "+010000-01-01", "Jan 5 2027 10:00 PST"]) { r = await J("/me", { method: "PATCH", json: { examDate: bad } }, tok); ok("1", `exam date ${JSON.stringify(bad)} is refused (strict YYYY-MM-DD)`, r.s === 400); }
r = await fetch(B + "/api/decks", { headers: { authorization: "xxxxxxx" + "Bearer " + tok } }); ok("1", "a bearer token with a garbage prefix is refused", r.status === 401);
r = await J("/me", { method: "PATCH", json: { examDate: exam, exam: "GATE", language: "Hindi", timezone: "Asia/Kolkata" } }, tok); ok("1", "exam date, exam and language saved", r.s === 200 && r.d.user.language === "Hindi");
r = await J("/me", { method: "PATCH", json: { language: "English" } }, tok);
// before any material: no plan, clear message
r = await J("/plan/rebuild", { method: "POST", json: { syllabus: "none", within: { days: 5 } } }, tok); ok("7", "starter plan without material gives a clear message", r.s === 400 && /material/i.test(r.d.error));
// 2-3 upload with a socket listening
const events = []; const sock = io(B, { auth: { token: tok } }); await new Promise(res => sock.on("connect", res)); sock.on("job", e => { events.push(e.stage); if (e.error) events.push("ERR:" + e.error); });
const fd = new FormData(); fd.append("file", new Blob([fs.readFileSync(process.env.PDF || "./tests/sample.pdf")], { type: "application/pdf" }), "Physical Chemistry notes.pdf");
r = await J("/upload", { method: "POST", body: fd }, tok); ok("2-3", "upload accepted with 202 and a job id", r.s === 202 && !!r.d.id); const id = r.d.id;
for (let i = 0; i < 90 && !events.includes("ready") && !events.includes("failed"); i++) await new Promise(r => setTimeout(r, 1000));
ok("3", "socket reports stored/summarising/cards/ready in order", JSON.stringify(events.filter(e => e !== "stored")) === JSON.stringify(["summarising", "cards", "ready"]), events.join(">"));
const decks = (await J("/decks", {}, tok)).d, deck = decks.find(d => d.id === id || d._id === id);
ok("4", "Summariser (CrewAI) summary and outline stored", !!deck?.summary && deck.outline?.length >= 2);
const calls = await (await fetch("http://127.0.0.1:8010/calls")).json();
ok("4-5", "CrewAI called the model API (two tasks)", calls.length >= 2, `${calls.length} calls`);
ok("5", "Quiz agent produced 12 cards and 6 mock questions", deck?.cards?.length === 12 && deck?.mcqs?.length === 6, `${deck?.cards?.length} cards, ${deck?.mcqs?.length} mcqs`);
// The API hides fileKey from clients on purpose, so read it from the database. Storage is S3 when S3_ENDPOINT is set, else the upload folder (UPLOAD_DIR).
const mongoose = (await import("mongoose")).default; const dbc = await mongoose.createConnection(process.env.MONGO_URL || "mongodb://localhost:27017/focusflow").asPromise();
const fileKey = (await dbc.db.collection("decks").findOne({ _id: new mongoose.Types.ObjectId(id) }))?.fileKey;
ok("6", "deck saved in MongoDB with status ready", deck?.status === "ready" && !!fileKey);
ok("6", "the API does not expose fileKey to the client", deck && !("fileKey" in deck));
let readStored, S3, c; const useS3 = !!process.env.S3_ENDPOINT;
if (useS3) { S3 = await import("@aws-sdk/client-s3"); c = new S3.S3Client({ region: "ap-south-1", endpoint: process.env.S3_ENDPOINT, forcePathStyle: true, credentials: { accessKeyId: "x", secretAccessKey: "x" } }); readStored = async () => Buffer.from(await (await c.send(new S3.GetObjectCommand({ Bucket: process.env.S3_BUCKET || "focusflow-test", Key: fileKey }))).Body.transformToByteArray()); }
else { const path = await import("path"); readStored = () => fs.promises.readFile(path.join(process.env.UPLOAD_DIR || "./uploads", fileKey)); }
const bytes = await readStored().catch(() => null);
ok("6", `original PDF stored (${useS3 ? "S3" : "disk"}, byte-for-byte)`, !!bytes && bytes.equals(fs.readFileSync(process.env.PDF || "./tests/sample.pdf")), fileKey);
// 7
r = await J("/plan", {}, tok); ok("7", "starter plan exists straight after the upload", r.d?.source === "starter" && r.d.days.length >= 20, `${r.d?.days?.length} days`);
ok("7", "plan ends on the exam date and has rest days", r.d.days.at(-1).date === exam && r.d.days.some(d => d.rest));
r = await J("/today", {}, tok); ok("7", "today shows a plan day and cards due", !!r.d.day?.tasks?.length && r.d.due.length === 12, `${r.d.due.length} due`);
// 8
r = await J("/session?minutes=25&mode=both", {}, tok); ok("8", "session sized to the budget, topics interleaved", r.d.recall.length > 0 && r.d.mixed.length > 0 && new Set(r.d.recall.slice(0, 3).map(x => x.topic)).size > 1, `${r.d.recall.length} recall + ${r.d.mixed.length} mixed, ~${r.d.minutes} min`);
const cards = r.d.recall; const dk = cards[0].deck;
r = await J("/review", { method: "POST", json: { deck: dk, card: cards[0].id, grade: 3, certainty: 3 } }, tok); ok("8", "FSRS schedules a right answer into the future", r.s === 200 && new Date(r.d.due) > new Date(Date.now() + 864e5), r.d.due);
r = await J("/review", { method: "POST", json: { deck: dk, card: cards[1].id, grade: 0, certainty: 3 } }, tok); ok("8", "a confident error is flagged for replay", r.s === 200 && r.d.confidentError === true);
const d2 = (await J("/decks", {}, tok)).d[0]; const c0 = d2.cards.find(x => x._id === cards[0].id || x.id === cards[0].id);
ok("8", "FSRS memory state (stability, difficulty) persisted", c0.memory?.stability > 0 && c0.memory?.difficulty > 0, `S=${c0.memory?.stability?.toFixed(1)} D=${c0.memory?.difficulty?.toFixed(1)}`);
ok("8", "recheck date set one week ahead for the confident error", !!d2.cards.find(x => (x._id || x.id) === cards[1].id).recheck);
r = await J("/review", { method: "POST", json: { deck: dk, card: cards[2].id, grade: 9 } }, tok); ok("8", "an invalid grade is refused", r.s === 400);
// 9-10
const topics = [{ topic: "Thermodynamics", correct: 2, total: 5, confidentWrong: 2 }, { topic: "Equilibrium", correct: 4, total: 5, confidentWrong: 0 }, { topic: "Kinetics", correct: 3, total: 4, confidentWrong: 0 }];
await J("/reflections", { method: "POST", json: { text: "I confused enthalpy with entropy again." } }, tok);
const before = (await (await fetch("http://127.0.0.1:8010/calls")).json()).length;
const answers = [{ topic: "Thermodynamics", deck: dk, i: 0, chosen: 2, right: false, level: 3, errorType: "misconception" }, { topic: "Thermodynamics", deck: dk, i: 1, chosen: 0, right: true, level: 2 }, { topic: "Equilibrium", deck: dk, i: 2, chosen: 1, right: true, level: 1 }, { topic: "Equilibrium", right: true, level: 9 }];
r = await J("/test/submit", { method: "POST", json: { attempt: "a1", topics, answers } }, tok);
ok("9", "Analyst/Planner (AutoGen) returned weak topics", r.s === 200 && r.d.weakTopics?.[0]?.topic === "Thermodynamics", JSON.stringify(r.d?.weakTopics || r.d));
ok("10", "Planner replaced the starter plan with an agents plan", r.d?.source === "agents" && r.d.days.length > 0 && r.d.days[0].date === new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
const after = await (await fetch("http://127.0.0.1:8010/calls")).json(); ok("9-10", "AutoGen made two model calls (analyst then planner)", after.length - before >= 2, `${after.length - before} calls`);
ok("9-10", "no temperature/top_p was sent to the API", after.every(c => !c.has_temperature));
r = await J("/test/submit", { method: "POST", json: { attempt: "a1", topics, answers } }, tok); const cal = (await J("/calibration", {}, tok)).d;
ok("9", "per-question answers stored once; invalid certainty rejected; accuracy by certainty readable", cal[2].n === 1 && cal[2].right === 0 && cal[1].n === 1 && cal[0].n === 1 && cal[0].right === 1, JSON.stringify(cal));
const prog = (await J("/progress", {}, tok)).d; ok("9", "a repeated submit is not double counted", prog.find(p => p.topic === "Thermodynamics").total === 5);
ok("9", "progress feeds the heatmap (per topic accuracy, confident errors)", prog.length === 3 && prog[2].confidentWrong === 2 || prog.some(p => p.confidentWrong === 2));
{ const col = dbc.db.collection("decks"), _id = new mongoose.Types.ObjectId(id), len0 = (await col.findOne({ _id })).mcqs.length;
  r = await J("/results", { method: "POST", json: { attempt: "seen-1", topics: [{ topic: "Kinetics", correct: 1, total: 2 }], answers: [], seen: [{ deck: id, i: len0 + 5 }, { deck: id, i: 1.5 }, { deck: id, i: "2" }, { deck: id, i: -1 }, { deck: id, i: 0 }] } }, tok);
  const after = (await col.findOne({ _id })).mcqs;
  ok("9", "a seen index past the cards leaves the mcqs array unchanged and writes nothing", r.s === 200 && after.length === len0 && after.every((m, k) => k === 0 ? !!m?.seenAt : !m?.seenAt) && after.every(m => m !== null), `${len0} -> ${after.length}`); }
// Then a different attempt id, three at once (stores a second attempt, so progress is checked above, before it).
{ const n = "a-" + Date.now(), call = () => J("/test/submit", { method: "POST", json: { attempt: n, topics, answers } }, tok); const both = await Promise.all([call(), call(), call()]); const codes = both.map(x => x.s).sort().join();
  ok("9", "three identical submits at once: one is stored, the others are told it is already being saved (409)", both.filter(x => x.s === 200).length === 1 && both.filter(x => x.s === 409).length === 2, codes); }
// YouTube path and validation
fd.delete?.("file"); const f2 = new FormData(); f2.append("url", "https://example.com/video");
r = await J("/upload", { method: "POST", body: f2 }, tok);
ok("2", "a non-YouTube link is refused at once with a clear message", r.s === 400 && /YouTube/.test(r.d?.error || ""), r.d?.error);
const f2b = new FormData(); f2b.append("url", "http://www.youtube.com/watch?v=dQw4w9WgXcQ"); r = await J("/upload", { method: "POST", body: f2b }, tok); ok("2", "a YouTube link that is not https is refused", r.s === 400);
const f3 = new FormData(); f3.append("url", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"); const ev3 = []; sock.on("job", e => ev3.push(e)); await J("/upload", { method: "POST", body: f3 }, tok); await new Promise(r => setTimeout(r, 6000));
log.push(`INFO  2     YouTube transcript fetch outcome in this sandbox (no internet): ${ev3.map(e => e.stage + (e.error ? ": " + e.error : "")).join(" > ")}`);
// rooms
const mk = async t => { const s = io(B, { auth: { token: t } }); await new Promise(res => s.on("connect", res)); return s; };
const r2 = await J("/auth/register", { method: "POST", json: { email: "b" + email, password: "correct horse", name: "Ravi Kumar" } });
const s1 = await mk(tok), s2 = await mk(r2.d.token); let st1, st2; s1.on("room:state", s => st1 = s); s2.on("room:state", s => st2 = s);
s1.emit("room:join", "gate-chem"); await new Promise(r => setTimeout(r, 300)); s2.emit("room:join", "gate-chem"); await new Promise(r => setTimeout(r, 300));
ok("rooms", "two members see each other", st1?.members?.length === 2 && st2?.members?.length === 2, st1?.members?.map(m => m.name).join(", "));
s2.emit("room:progress", "gate-chem", { done: 7, total: 20 }); await new Promise(r => setTimeout(r, 300)); ok("rooms", "progress is shared inside the room", st1.members.find(m => m.name === "Ravi Kumar")?.done === 7);
ok("rooms", "members are listed alphabetically (never ranked)", st1.members.map(m => m.name).join() === [...st1.members.map(m => m.name)].sort().join());
ok("rooms", "no user ids leak to other members", st1.members.every(m => !("uid" in m) && !("id" in m)));
s2.disconnect(); await new Promise(r => setTimeout(r, 400)); ok("rooms", "a member who leaves is removed", st1.members.length === 1);
s1.emit("room:progress", "not-joined", { done: 1, total: 2 });
// misc
r = await J("/decks", {}); ok("auth", "API refuses requests without a token", r.s === 401);
r = await J(`/decks/${id}`, { method: "DELETE" }, tok); ok("6", "deleting a deck also removes the stored file", r.s === 200 && await readStored().then(() => false, () => true));
// sign-out and account deletion (the checks in tests/http.test.mjs use stand-in models; these use the real database)
const out = await J("/auth/register", { method: "POST", json: { email: "c" + email, password: "correct horse", name: "Mina Das" } }); const t3 = out.d.token;
// the cookie sign-in the browser app uses
const login = await fetch(B + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "c" + email, password: "correct horse" }) }); const sc = login.headers.get("set-cookie") || "", cookie = sc.split(";")[0];
ok("auth", "sign-in sets an HttpOnly, SameSite=Strict session cookie", /ff_session=/.test(sc) && /HttpOnly/i.test(sc) && /SameSite=Strict/i.test(sc), sc.replace(/=[^;]+/, "=…").slice(0, 90));
r = await fetch(B + "/api/decks", { headers: { cookie } }); ok("auth", "the cookie alone signs in a read", r.status === 200);
r = await fetch(B + "/api/reflections", { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ text: "x" }) }); ok("auth", "a cookie-signed change without the guard header is refused (403)", r.status === 403);
r = await fetch(B + "/api/reflections", { method: "POST", headers: { cookie, "content-type": "application/json", "x-requested-with": "focusflow" }, body: JSON.stringify({ text: "A short note." }) }); ok("auth", "the same change with the guard header is accepted", r.status === 200);
r = await J("/auth/logout", { method: "POST" }, t3); ok("auth", "sign-out succeeds", r.s === 200);
r = await J("/decks", {}, t3); ok("auth", "the token no longer works after sign-out", r.s === 401);
r = await fetch(B + "/api/decks", { headers: { cookie } }); ok("auth", "the cookie no longer works after sign-out either", r.status === 401);
r = await J("/auth/login", { method: "POST", json: { email: "C" + email.toUpperCase(), password: "correct horse" } }); ok("auth", "an address in other letter case signs in to the same account", r.s === 200);
const t4 = r.d.token; r = await J("/me", { method: "DELETE" }, t4); ok("auth", "deleting the account without the password is refused", r.s === 403 && r.d?.code === "password", JSON.stringify(r.d));
r = await J("/me", { method: "DELETE", json: { password: "not the password" } }, t4); ok("auth", "deleting with a wrong password is refused", r.s === 403);
r = await J("/me", { method: "DELETE", json: { password: "correct horse" } }, t4); ok("auth", "deleting the account with the password succeeds", r.s === 200 && r.d.deleted === true, JSON.stringify(r.d));
r = await J("/auth/login", { method: "POST", json: { email: "c" + email, password: "correct horse" } }); ok("auth", "a deleted account cannot sign in", r.s === 401);
console.log(log.join("\n")); console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(0);
