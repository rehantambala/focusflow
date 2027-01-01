// The S3 path of the real routes, against a stand-in store on this computer and a temporary MongoDB. No request leaves the machine.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { readFile } from "node:fs/promises";
import { skip, start } from "./mongo.mjs"; import { bucket } from "./bucket.mjs";
const BUCKET = "ff-test"; let b3, objects, asked, s, pdf, n = 0;
before(async () => { if (skip) return; pdf = await readFile(new URL("./sample.pdf", import.meta.url)); b3 = await bucket(BUCKET); ({ objects, asked } = b3); s = await start("bucket", 0, b3.settings); });
after(async () => { if (skip) return; await s.stop(); b3.stop(); });
const send = async (who, name = "notes.pdf") => { const form = new FormData(); form.append("file", new Blob([pdf, Buffer.from(`\n% ${++n}\n`)], { type: "application/pdf" }), name); const r = await fetch(s.base + "/upload", { method: "POST", headers: { authorization: "Bearer " + who.token }, body: form }); return { s: r.status, d: await r.json() }; };
// There is no agents service here, so each job ends as failed after the file is stored.
const ended = async id => { for (let i = 0; i < 200; i++) { const d = await s.app.Deck.findById(id).lean(); if (d.status === "failed" && !s.app.running.has(id)) return d; await new Promise(r => setTimeout(r, 50)); } throw new Error("the job did not end"); };
const added = async (who, name) => { const r = await send(who, name); assert.equal(r.s, 202); return ended(r.d.id); };

test("an upload is stored under the account's own prefix, and read back as it was sent", { skip }, async () => {
  const who = await s.person(), d = await added(who); assert.ok(d.fileKey.startsWith(`${who.id}/`)); const held = objects.get(d.fileKey); assert.ok(held.subarray(0, pdf.length).equals(pdf)); assert.equal(held.length, pdf.length + `\n% ${n}\n`.length);
  const size = (await s.call(who, "GET", "/me/export")).d.files[0].size; assert.equal(size, held.length, "the download of the account's data asks the store for the size");
  const before = asked.length, again = await s.call(who, "POST", `/decks/${d._id}/retry`, {}); assert.equal(again.s, 202); await ended(String(d._id)); assert.ok(asked.slice(before).some(x => x.method === "GET" && x.key === d.fileKey), "a second try reads the stored copy"); assert.ok(objects.has(d.fileKey));
});
test("deleting a file removes its object and no other; another account cannot", { skip }, async () => {
  const who = await s.person(), other = await s.person(), a = await added(who, "a.pdf"), b = await added(who, "b.pdf"); assert.equal((await s.call(other, "DELETE", `/decks/${a._id}`)).s, 404); assert.ok(objects.has(a.fileKey)); assert.equal((await s.call(null, "DELETE", `/decks/${a._id}`)).s, 401);
  assert.equal((await s.call(who, "DELETE", `/decks/${a._id}`)).s, 200); assert.equal(objects.has(a.fileKey), false); assert.equal(objects.has(b.fileKey), true); assert.equal(await s.app.Deck.exists({ _id: a._id }), null);
});
test("deleting an account removes every object of it and none of another; if the store refuses, the account stays", { skip }, async () => {
  const who = await s.person(), other = await s.person(), a = await added(who), b = await added(who, "b.pdf"), c = await added(other); b3.refuse = q => q.method === "POST";
  const kept = await s.call(who, "DELETE", "/me"); assert.equal(kept.s, 502); assert.ok(await s.app.User.exists({ _id: who.id })); assert.ok(objects.has(a.fileKey)); b3.refuse = null;
  const gone = await s.call(who, "DELETE", "/me"); assert.equal(gone.s, 200); assert.deepEqual([a, b, c].map(d => objects.has(d.fileKey)), [false, false, true]); assert.equal(await s.app.Deck.countDocuments({ user: who.id }), 0);
});
test("a write that the store refuses leaves no object and no record of a file, and the upload says why", { skip }, async () => {
  const who = await s.person(), before = new Set(objects.keys()); b3.refuse = q => q.method === "PUT"; let d; try { d = await added(who); } finally { b3.refuse = null; }
  assert.deepEqual(new Set(objects.keys()), before); assert.equal(d.fileKey, undefined, "no key of a file that is not there"); assert.equal(d.fileHash, undefined); assert.match(d.failure.error, /could not be stored/); assert.equal(await s.app.Material.countDocuments({ user: who.id }), 0);
  assert.equal((await s.call(who, "GET", "/me/export")).d.files.length, 0); assert.equal((await s.call(who, "POST", `/decks/${d._id}/retry`, {})).s, 409, "there is nothing to read again"); assert.equal((await s.call(who, "DELETE", `/decks/${d._id}`)).s, 200);
  assert.equal((await added(who)).fileKey.startsWith(who.id), true, "the same file can be added again");
});
test("a file whose record cannot be written is taken out of the store again", { skip }, async () => {
  const who = await s.person(), before = new Set(objects.keys()), from = asked.length, { save } = s.app.Deck.prototype; let d;
  s.app.Deck.prototype.save = function (...a) { if (this.fileKey) return Promise.reject(new Error("the database is away")); return save.apply(this, a); }; try { d = await added(who); } finally { s.app.Deck.prototype.save = save; }
  assert.ok(asked.slice(from).some(x => x.method === "PUT"), "the file had been stored"); assert.deepEqual(new Set(objects.keys()), before); assert.equal(d.fileKey, undefined); assert.match(d.failure.error, /could not be stored/);
});
test("nothing is ever made public: no open access is asked for, and no address of a file leaves the server", { skip }, async () => {
  const who = await s.person(), d = await added(who), out = JSON.stringify([(await s.call(who, "GET", "/decks")).d, (await s.call(who, "GET", `/decks/${d._id}`)).d, (await s.call(who, "GET", "/me/export")).d]); for (const secret of [d.fileKey, BUCKET, "X-Amz-Signature", b3.url]) assert.ok(!out.includes(secret), secret);
  for (const x of asked) { assert.ok(!Object.keys(x.headers).some(h => h === "x-amz-acl" || h.startsWith("x-amz-grant")), `${x.method} ${x.url}`); assert.doesNotMatch(x.url, /[?&](acl|policy|website|cors|publicAccessBlock)\b/); assert.ok(x.headers.authorization, "every request is signed"); }
  assert.equal((await fetch(`${b3.url}/${BUCKET}/${d.fileKey}`)).status, 403);
});
