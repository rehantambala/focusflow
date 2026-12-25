// An upload is refused before its body is read when the account is already sending one, when it is too large, or when the server is receiving as many as it may.
// Requests are written by hand on a socket, so that a body can be left half sent. The database is replaced by stand-ins.
process.env.FOCUSFLOW_TEST = "1"; process.env.JWT_SECRET = "test-secret-".repeat(4); delete process.env.MAX_UPLOADS_IN_FLIGHT; delete process.env.MAX_UPLOAD_MB;
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import net from "node:net"; import mongoose from "mongoose";

const app = await import("../index.js"), { server, io, User, Deck } = app; let port;
Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
const users = new Map(), q = v => ({ select() { return this; }, sort() { return this; }, lean: async () => v, then: (a, b) => Promise.resolve(v).then(a, b) });
User.findById = id => q(users.get(String(id)) ?? null); Deck.findOne = () => q(null); Deck.countDocuments = async () => 40; // the last check before a job: a file that gets this far was read in full
const person = () => { const id = new mongoose.Types.ObjectId().toHexString(); users.set(id, { _id: id, id, tokenVersion: 0 }); return app.issue({ cookie() {} }, { id, tokenVersion: 0 }).token; };
const wait = ms => new Promise(r => setTimeout(r, ms)), HEAD = '--b\r\nContent-Disposition: form-data; name="file"; filename="notes.txt"\r\nContent-Type: text/plain\r\n\r\n', END = "\r\n--b--\r\n";
// Sends the headers and the start of a file. `answer` is the reply, or null when none came within the time given.
const start = (token, length = 1_000_000) => { const s = net.connect(port, "127.0.0.1"); let got = ""; s.on("data", d => (got += d)); s.on("error", () => {});
  s.write(`POST /api/upload HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer ${token}\r\nContent-Type: multipart/form-data; boundary=b\r\nContent-Length: ${length}\r\n\r\n${HEAD}`);
  return { s, answer: async (ms = 800) => { for (let t = 0; t < ms; t += 10) { if (/\r\n\r\n[\s\S]*\}/.test(got)) return { status: +got.split(" ")[1], error: JSON.parse(got.slice(got.indexOf("{"), got.lastIndexOf("}") + 1)).error }; await wait(10); } return null; } }; };
const whole = async token => { const u = start(token, HEAD.length + 5 + END.length); u.s.write("notes" + END); const a = await u.answer(3000); u.s.destroy(); return a; };
const READ = /You have 40 uploads/; // the answer of a file that was let in and read
before(async () => { await new Promise(r => server.listen(0, "127.0.0.1", r)); port = server.address().port; });
after(async () => { io.close(); server.closeAllConnections(); await new Promise(r => server.close(r)); });

test("a second file from the same account is refused while the first is still arriving, before its body is sent", async () => {
  const token = person(), first = start(token); await wait(100); const second = start(token);
  const a = await second.answer(); assert.equal(a?.status, 429); assert.match(a.error, /still being sent/);
  assert.equal(await first.answer(100), null, "the first goes on"); const other = await whole(person()); assert.match(other.error, READ, "another person is served");
  first.s.destroy(); second.s.destroy(); await wait(50);
});

test("two requests at the same moment cannot both take the place", async () => {
  const token = person(), pair = [start(token), start(token)], got = await Promise.all(pair.map(x => x.answer()));
  assert.deepEqual(got.map(x => x?.status).sort(), [429, undefined]); pair.forEach(x => x.s.destroy()); await wait(50);
});

test("an upload that is given up part-way frees the place, and so does one that ends or is refused", async () => {
  const token = person(), first = start(token); await wait(100); first.s.destroy(); await wait(100);
  assert.match((await whole(token)).error, READ, "after a cancelled upload"); assert.match((await whole(token)).error, READ, "after a finished one");
  const bad = start(token, 40); bad.s.write("x".repeat(40)); await bad.answer(); bad.s.destroy(); await wait(50); assert.match((await whole(token)).error, READ, "after a body that could not be read");
});

test("the server receives four uploads at a time, answers 429 to the next, and lets it in once one has ended", async () => {
  const held = Array.from({ length: 4 }, () => start(person())); await wait(150);
  const token = person(), fifth = start(token), a = await fifth.answer(); assert.equal(a?.status, 429); assert.match(a.error, /Many files are being sent/); fifth.s.destroy();
  held.pop().s.destroy(); await wait(100); assert.match((await whole(token)).error, READ, "a refusal for the whole server leaves the account's own place free"); held.forEach(x => x.s.destroy()); await wait(50);
});

test("a body declared larger than a file may be is refused before it is read, and a file of the full size is not", async () => {
  const token = person(), big = start(token, 60 * 1024 * 1024), a = await big.answer(); assert.equal(a?.status, 413); assert.match(a.error, /larger than 50 MB/); big.s.destroy();
  const full = start(token, 50 * 1024 * 1024 + 300); assert.equal(await full.answer(200), null, "50 MB with its form around it is let in"); full.s.destroy(); await wait(50);
});
