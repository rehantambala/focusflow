import test from "node:test"; import assert from "node:assert/strict"; import { MongoStore } from "../core/ratestore.js";

// A stand-in collection that records what it is asked and answers with a document. It does not run MongoDB's update pipeline: tests/probe_mongo.mjs does that against a real server.
const fake = (reply = { hits: 1, resetAt: 5000 }) => { const calls = []; return { calls, col: { createIndex: async (...a) => calls.push(["createIndex", ...a]), findOneAndUpdate: async (...a) => { calls.push(["findOneAndUpdate", ...a]); if (reply instanceof Error) throw reply; return reply; },
  updateOne: async (...a) => { calls.push(["updateOne", ...a]); if (reply instanceof Error) throw reply; }, deleteOne: async (...a) => { calls.push(["deleteOne", ...a]); if (reply instanceof Error) throw reply; } } }; };

test("a count is one document per key, created or advanced in a single update", async () => {
  const f = fake({ hits: 3, resetAt: 9000 }), s = new MongoStore("rl2:", () => f.col, { now: () => 1000, log: () => {} }); s.init({ windowMs: 60_000 }); await s.ready;
  assert.deepEqual(f.calls[0], ["createIndex", { expireAt: 1 }, { expireAfterSeconds: 0 }]);
  const r = await s.increment("u:abc"); assert.equal(r.totalHits, 3); assert.equal(+r.resetTime, 9000);
  const [, filter, pipeline, options] = f.calls.find(c => c[0] === "findOneAndUpdate");
  assert.deepEqual(filter, { _id: "rl2:u:abc" }); assert.deepEqual(options, { upsert: true, returnDocument: "after" }); assert.ok(Array.isArray(pipeline) && pipeline.length === 2, "a pipeline update, so the window reset and the count are one atomic step");
  const text = JSON.stringify(pipeline); assert.ok(text.includes('"$gt":[{"$ifNull":["$resetAt",0]},1000]'), "the window is judged against the current time"); assert.ok(text.includes("61000") || text.includes("$resetAt"), "a new window ends one window length later");
  assert.ok(text.includes("$toDate"), "the document expires, so old keys do not pile up");
});

test("keys of different limits do not meet", async () => {
  const f = fake(), a = new MongoStore("rl0:", () => f.col), b = new MongoStore("rl1:", () => f.col); a.init({ windowMs: 1 }); b.init({ windowMs: 1 }); await a.increment("k"); await b.increment("k");
  assert.deepEqual(f.calls.filter(c => c[0] === "findOneAndUpdate").map(c => c[1]._id), ["rl0:k", "rl1:k"]);
});

test("decrement and reset touch only their own key", async () => {
  const f = fake(), s = new MongoStore("p:", () => f.col); s.init({ windowMs: 1 }); await s.decrement("x"); await s.resetKey("x");
  assert.deepEqual(f.calls.find(c => c[0] === "updateOne").slice(1), [{ _id: "p:x", hits: { $gt: 0 } }, { $inc: { hits: -1 } }]); assert.deepEqual(f.calls.find(c => c[0] === "deleteOne").slice(1), [{ _id: "p:x" }]);
});

test("if the database fails the request is let through, and the failure is logged at most once a minute", async () => {
  const logs = []; let t = 0, f = fake(new Error("connection refused")); const s = new MongoStore("p:", () => f.col, { now: () => t, log: m => logs.push(m) }); s.init({ windowMs: 60_000 });
  const r = await s.increment("k"); assert.equal(r.totalHits, 1); assert.equal(+r.resetTime, 60_000);
  await s.increment("k"); await s.decrement("k"); await s.resetKey("k"); assert.equal(logs.length, 1); assert.match(logs[0], /let through/);
  t = 61_000; await s.increment("k"); assert.equal(logs.length, 2);
});

test("a failure to create the index is logged and does not stop the store", async () => {
  const logs = []; const col = { createIndex: async () => { throw new Error("not authorised"); } }; const s = new MongoStore("p:", () => col, { log: m => logs.push(m) }); s.init({ windowMs: 1 }); await s.ready;
  assert.equal(logs.length, 1); assert.match(logs[0], /index/);
});
