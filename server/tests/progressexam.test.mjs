// GET /api/progress/exam: the saved exam's profile and the learner's latest mock test. Stand-in models, so no database is needed.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { PROFILES } from "../study/exams.js";
const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), PATH = "/api/progress/exam";
const users = new Map(), writes = []; let scores = [], base, io, server, issue;
// A query on one user: the chosen fields only, as the database would return them.
const pick = (d, fields) => (d && fields ? Object.fromEntries(fields.split(" ").filter(k => k in d).map(k => [k, d[k]])) : d);
const query = list => { let rows = [...list], fields; const o = { select: f => { fields = f; return o; }, lean: () => o,
  sort: by => { const [[k, way]] = Object.entries(by); rows.sort((x, y) => way * (x[k] - y[k])); return o; }, then: (ok, no) => Promise.resolve(pick(rows[0] ?? null, fields)).then(ok, no) }; return o; };
const person = (id, exam) => users.set(id, { _id: id, id, email: `${id[0]}@example.com`, name: "Student", hash: "secret-hash", tokenVersion: 0, exam });
const mock = (user, day, net, more = {}) => ({ _id: "f".repeat(24), user, attempt: "mock-" + day, rule: "JEE_MAIN", exam: "JEE", at: new Date(`2026-12-${day}T10:00:00Z`), net, marks: net, penalty: 0, maxMarks: 40, correct: 6, wrong: 3, unattempted: 1, ...more });
before(async () => {
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4) });
  const app = await import("../index.js"), { User, Score } = app; ({ io, server, issue } = app);
  const mongoose = (await import("mongoose")).default; Object.defineProperty(mongoose.connection, "readyState", { get: () => 1 });
  User.findById = id => query([users.get(String(id))].filter(Boolean));
  Score.findOne = f => { assert.deepEqual(Object.keys(f), ["user", "exam"]); return query(scores.filter(s => s.user === String(f.user) && (s.exam ?? null) === f.exam)); };
  for (const M of [User, Score]) for (const k of ["create", "insertMany", "updateOne", "updateMany", "deleteOne", "deleteMany", "findByIdAndUpdate", "findOneAndUpdate"]) M[k] = async () => { writes.push(k); };
  await new Promise(r => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { io.close(); await new Promise(r => server.close(r)); });
const get = async (id, { path = PATH, ...o } = {}) => { const token = id && issue({ cookie() {} }, users.get(id)).token;
  const r = await fetch(base + path, { ...o, headers: { ...(id && { cookie: `${await cookieName()}=${token}` }), ...o.headers } }); return { s: r.status, d: await r.json().catch(() => null) }; };
let named; const cookieName = async () => { if (!named) issue({ cookie: n => { named = n; } }, users.get(A)); return named; };

test("the route refuses a caller who is not signed in", async () => {
  person(A, "JEE"); scores = [mock(A, "10", 12)]; const r = await get(null); assert.equal(r.s, 401); assert.deepEqual(Object.keys(r.d), ["error"]);
});
test("the latest mock test and the exam's profile are returned, in exactly the agreed shape", async () => {
  person(A, "JEE"); scores = [mock(A, "10", 12), mock(A, "20", 21 + 1 / 3), mock(A, "15", 30)]; writes.length = 0;
  const { s, d } = await get(A), p = PROFILES.JEE_MAIN; assert.equal(s, 200);
  assert.deepEqual(d, { exam: { key: "JEE_MAIN", name: "JEE Main", totalMarks: p.totalMarks, durationMinutes: p.durationMin, sections: ["Mathematics", "Physics", "Chemistry"].map(name => ({ name, marks: 100 })) },
    latestMock: { takenAt: "2026-12-20T10:00:00.000Z", netMarks: 21.3333, maxMarks: 40, correct: 6, wrong: 3, unattempted: 1 } });
  assert.doesNotMatch(JSON.stringify(d), /example\.com|hash|token|Student|email|"_?id"|attempt"|[abf]{24}/); assert.deepEqual(writes, []);
});
test("a second account never sees the first account's marks, whatever it sends", async () => {
  person(A, "JEE"); person(B, "NEET"); scores = [mock(A, "20", 33)];
  for (const path of [PATH, `${PATH}?user=${A}&uid=${A}&id=${A}`]) { const { s, d } = await get(B, { path }); assert.equal(s, 200); assert.equal(d.exam.key, "NEET"); assert.equal(d.latestMock, null); }
  scores.push(mock(B, "11", 5, { rule: "NEET", exam: "NEET" })); assert.equal((await get(B)).d.latestMock.netMarks, 5); assert.equal((await get(A)).d.latestMock.netMarks, 33);
});
test("only a mock test taken under the current exam is shown, also when a newer one belongs to another exam", async () => {
  person(A, "JEE"); scores = [mock(A, "10", 12), mock(A, "12", 14), mock(A, "20", 40, { rule: "GATE", exam: "GATE" })]; const net = async () => (await get(A)).d.latestMock?.netMarks ?? null;
  assert.equal(await net(), 14); person(A, "GATE"); assert.equal(await net(), 40);
  for (const exam of ["NEET", "University semester", "Other", undefined]) { person(A, exam); assert.equal(await net(), null, exam); } // University and Other share a marking rule, not their results
  scores.push(mock(A, "21", 3, { rule: "generic", exam: "University semester" })); person(A, "Other"); assert.equal(await net(), null); person(A, "University semester"); assert.equal(await net(), 3);
});
test("each paper's sections add up to its total", async () => {
  for (const [exam, key] of [["JEE", "JEE_MAIN"], ["NEET", "NEET"], ["GATE", "GATE"]]) { person(C, exam); const { exam: e } = (await get(C)).d;
    assert.equal(e.key, key); assert.equal(e.totalMarks, PROFILES[key].totalMarks); assert.equal(e.sections.reduce((n, x) => n + x.marks, 0), e.totalMarks); assert.equal(new Set(e.sections.map(x => x.name)).size, e.sections.length); }
});
test("no mock test gives null, and an exam without a profile has no totals and no sections", async () => {
  scores = []; for (const exam of ["University semester", "Other", undefined]) { person(C, exam);
    assert.deepEqual((await get(C)).d, { exam: { key: "generic", name: exam || "", totalMarks: null, durationMinutes: null, sections: [] }, latestMock: null }); }
});
test("only GET is answered", async () => {
  person(A, "JEE"); for (const method of ["POST", "PUT", "PATCH", "DELETE"]) assert.equal((await get(A, { method, headers: { "x-focusflow": "1" } })).s, 404, method);
});
