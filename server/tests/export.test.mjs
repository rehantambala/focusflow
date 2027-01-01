// The download of a person's data: what it holds, and what it says it leaves out. Real routes and a temporary MongoDB.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { createHash } from "node:crypto"; import { skip, start } from "./mongo.mjs";
let app, person, call, stop, base; before(async () => { if (!skip) ({ app, person, call, stop, base } = await start("export", 27200 + (process.pid % 90))); }); after(() => stop?.());
test("the export holds the call records and a list of the original files, and says what is not in it", { skip }, async () => {
  const who = await person(), other = await person(), text = "Entropy of an isolated system never decreases. ".repeat(12), fd = new FormData(); fd.append("file", new Blob([text]), "Unit 3 notes.txt");
  const sent = await fetch(base + "/upload", { method: "POST", headers: { authorization: "Bearer " + who.token }, body: fd }); assert.equal(sent.status, 202); const { id } = await sent.json();
  for (let i = 0; i < 200 && (await app.Deck.findById(id).lean()).status === "stored"; i++) await new Promise(r => setTimeout(r, 25)); // no agents service is running, so the job ends as failed with its file kept
  await app.Deck.create({ user: who.id, title: "Pasted text", status: "ready" }); await app.Deck.create({ user: who.id, title: "gone.pdf", ext: "pdf", fileKey: `${who.id}/gone.pdf`, status: "ready" });
  await app.AgentCall.create([{ user: who.id, route: "/summarise", ok: true, calls: 1, ms: 900, model: "main", status: 200, hash: "private-hash", output: { summary: "long answer" }, deck: id }, { user: other.id, route: "/theirs", ok: true }]);
  await app.Attempt.create({ user: who.id, attempt: "a", topic: "Heat", right: true }); await app.Result.create({ user: who.id, attempt: "a", topic: "Heat", correct: 1, total: 1 });
  const { s, d } = await call(who, "GET", "/me/export"); assert.equal(s, 200);
  assert.deepEqual(Object.keys(d).sort(), ["account", "agentCalls", "attempts", "cardChecks", "exportedAt", "extractedText", "files", "materials", "mistakes", "notes", "papers", "reports", "results", "scores", "studyTimes"]);
  const made = d.agentCalls.find(x => x.model === "main"); assert.deepEqual([made.route, made.ok, made.calls, made.ms, made.deck], ["/summarise", true, 1, 900, id]); assert.doesNotMatch(JSON.stringify(d.agentCalls), /theirs|private-hash|long answer/);
  const [one, lost, ...more] = d.files; assert.equal(more.length, 0, "pasted text has no file"); assert.deepEqual({ ...one, uploadedAt: null }, { material: id, name: "Unit 3 notes.txt", type: "txt", size: Buffer.byteLength(text), sha256: createHash("sha256").update(text).digest("hex"), uploadedAt: null });
  assert.ok(Math.abs(Date.parse(one.uploadedAt) - Date.now()) < 60_000); assert.deepEqual([lost.name, lost.size, lost.sha256], ["gone.pdf", null, null], "what is not known is null");
  assert.ok(Array.isArray(d.notes) && d.notes.some(x => /files themselves are not in this/.test(x)) && d.notes.some(x => /ask the owner/i.test(x))); assert.doesNotMatch(JSON.stringify(d), new RegExp(`${who.id}/`), "no storage key");
});
test("many answers arrive whole and as valid JSON", { skip }, async () => {
  const who = await person(); await app.Attempt.insertMany(Array.from({ length: 5000 }, (_, i) => ({ user: who.id, attempt: "p", topic: "Heat", qIndex: i })));
  const { d } = await call(who, "GET", "/me/export"); assert.equal(d.attempts.length, 5000); assert.deepEqual([d.results, d.files, d.agentCalls], [[], [], []]);
});
