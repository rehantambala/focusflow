// Who can sign up, and for which exam: the box, both ways to create an account, the accounts from before it, and OPEN_EXAMS. The real routes on a temporary MongoDB; Google's check of its token is a stand-in.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { spawnSync } from "node:child_process"; import { skip, start } from "./mongo.mjs"; import { NOTICE } from "../../shared/notice.js";
let app, person, call, stop, google = null, n = 0;
before(async () => { if (skip) return; const { OAuth2Client } = await import("google-auth-library"); OAuth2Client.prototype.verifyIdToken = async () => ({ getPayload: () => google });
  ({ app, person, call, stop } = await start("signup", 27000 + (process.pid % 90), { GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com", PWNED_CHECK: "false", OPEN_EXAMS: "" })); }); after(() => stop?.());
const DAY = 864e5, PASSWORD = "river-lantern-47", email = () => `qa-signup-${++n}@example.com`, BAD = { missing: {}, false: { accept: false }, text: { accept: "true" }, number: { accept: 1 }, object: { accept: { $ne: false } }, list: { accept: [true] }, null: { accept: null } };
const register = (address, more) => call(null, "POST", "/auth/register", { email: address, password: PASSWORD, ...more }), viaGoogle = (sub, address, more) => { google = { sub, email: address, email_verified: true, name: "QA" }; return call(null, "POST", "/auth/google", { credential: "x", ...more }); };
const fresh = (u, what) => { assert.equal(u.accepted.version, NOTICE, what); assert.ok(Math.abs(Date.now() - u.accepted.at) < 60e3, what); };

test("neither way of signing up creates an account unless the box is true itself", { skip }, async () => {
  for (const [name, more] of Object.entries(BAD)) for (const [way, go] of [["password", a => register(a, more)], ["Google", a => viaGoogle("no-" + name, a, more)]]) {
    const address = email(), r = await go(address); assert.equal(r.s, 400, `${way}, ${name}`); assert.equal(r.d.code, "accept"); assert.match(r.d.error, /18 or over/); assert.equal(await app.User.countDocuments({ email: address }), 0, `${way}, ${name}: no account`); }
});
test("with the box, each way stores the version and the time, and the profile says only that it was accepted", { skip }, async () => {
  const a = email(), b = email();
  for (const [address, r] of [[a, await register(a, { accept: true, accepted: { version: "forged", at: "2001-01-01" } })], [b, await viaGoogle("yes", b, { accept: true })]]) { assert.equal(r.s, 200); assert.equal(r.d.user.accepted, true); fresh(await app.User.findOne({ email: address }).lean(), address); }
});
test("an account from before the box still signs in, is asked once, and only it is changed", { skip }, async () => {
  const old = await person({ googleId: "old", emailVerified: true, email: email() }), other = await person();
  const r = await viaGoogle("old", old.u.email); assert.equal(r.s, 200, "no box is needed to sign in"); assert.equal(r.d.user.accepted, false); assert.equal((await call(old, "GET", "/me")).d.user.accepted, false);
  assert.equal((await call(null, "POST", "/me/accept", { accept: true })).s, 401, "no cookie"); for (const [name, more] of Object.entries(BAD)) assert.equal((await call(old, "POST", "/me/accept", more)).s, 400, name); assert.equal((await app.User.findById(old.id).lean()).accepted, undefined);
  const yes = await call(old, "POST", "/me/accept", { accept: true, id: other.id, user: other.id, _id: other.id }); assert.equal(yes.s, 200); assert.equal(yes.d.user.accepted, true); const first = await app.User.findById(old.id).lean(); fresh(first, "stored");
  assert.equal((await app.User.findById(other.id).lean()).accepted, undefined, "another account's id in the request changes nothing");
  assert.equal((await call(old, "POST", "/me/accept", { accept: true })).s, 200); assert.deepEqual((await app.User.findById(old.id).lean()).accepted, first.accepted, "the first time is kept");
});
test("the acceptance is in the download, and goes with the account", { skip }, async () => {
  const a = email(); await register(a, { accept: true }); const u = await app.User.findOne({ email: a }), who = { token: app.issue({ cookie() {} }, u).token };
  const d = (await call(who, "GET", "/me/export")).d; assert.equal(d.account.accepted.version, NOTICE); assert.equal(new Date(d.account.accepted.at).getTime(), u.accepted.at.getTime());
  assert.equal((await call(who, "DELETE", "/me", { password: PASSWORD })).s, 200); assert.equal(await app.User.countDocuments({ email: a }), 0);
});
test("without OPEN_EXAMS three exams are open: they are listed to everyone, and the server refuses the others", { skip }, async () => {
  const names = r => r.d.map(x => x.exam), open = ["University semester", "GATE", "Other"]; assert.deepEqual(names(await call(null, "GET", "/auth/exams")), open);
  const who = await person({ exam: undefined }), examDate = new Date(Date.now() + 40 * DAY).toISOString().slice(0, 10); assert.deepEqual(names(await call(who, "GET", "/exams")), open);
  for (const exam of ["JEE", "NEET"]) { const r = await call(who, "PATCH", "/me", { exam, examDate }); assert.equal(r.s, 400, exam); assert.equal(r.d.error, "Choose one of the listed exams."); } const kept = await app.User.findById(who.id).lean(); assert.equal(kept.exam, undefined); assert.equal(kept.examDate, undefined, "nothing of a refused request is saved");
  for (const exam of open) assert.equal((await call(who, "PATCH", "/me", { exam, examDate })).s, 200, exam);
  assert.deepEqual((await call(who, "GET", "/plan/settings")).d.syllabuses.map(s => s.id), ["gate_cs.2027"]); const r = await call(who, "POST", "/plan/rebuild", { syllabus: "jee_main.2027" }); assert.equal(r.s, 400); assert.equal(r.d.error, "Choose one of the listed syllabuses.");
});
test("an account that already has JEE or NEET keeps it, and can save it again", { skip }, async () => {
  for (const exam of ["JEE", "NEET"]) { const who = await person({ exam }), examDate = new Date(Date.now() + 50 * DAY).toISOString().slice(0, 10);
    assert.deepEqual((await call(who, "GET", "/exams")).d.map(x => x.exam), ["University semester", "GATE", ...(exam === "JEE" ? ["JEE"] : ["NEET"]), "Other"]);
    const r = await call(who, "PATCH", "/me", { exam, examDate }); assert.equal(r.s, 200, exam); assert.equal(r.d.user.exam, exam); assert.equal((await call(who, "PATCH", "/me", { exam: exam === "JEE" ? "NEET" : "JEE" })).s, 400, "the other closed exam is still closed"); }
  const jee = await person({ exam: "JEE", examDate: new Date(Date.now() + 40 * DAY) }); assert.ok((await call(jee, "GET", "/plan/settings")).d.syllabuses.some(s => s.id === "jee_main.2027")); assert.equal((await call(jee, "POST", "/plan/rebuild", { syllabus: "jee_main.2027" })).s, 200);
  const chosen = await person({ exam: "Other", examDate: new Date(Date.now() + 40 * DAY), planSettings: { syllabus: "jee_main.2027" } }); assert.equal((await call(chosen, "POST", "/plan/rebuild", { syllabus: "jee_main.2027" })).s, 200, "a syllabus already chosen is kept too");
});
test("OPEN_EXAMS is read with its spaces, in the app's order, and a name it does not know is reported and left out", () => {
  const read = v => { const r = spawnSync(process.execPath, ["--input-type=module", "-e", 'const m = await import("./index.js"); console.log("open:" + JSON.stringify(m.OPEN_EXAMS)); process.exit(0);'], { cwd: new URL("..", import.meta.url), encoding: "utf8", env: { ...process.env, FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4), OPEN_EXAMS: v } }); return [JSON.parse(/open:(.*)/.exec(r.stdout)[1]), r.stderr]; };
  assert.deepEqual(read(" Other , JEE,GATE ")[0], ["GATE", "JEE", "Other"]); const [list, said] = read("GATE,SAT"); assert.deepEqual(list, ["GATE"]); assert.match(said, /SAT/); assert.deepEqual(read("SAT")[0], ["University semester", "GATE", "Other"], "a list with no known name opens the default");
});
