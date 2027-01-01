import test from "node:test"; import assert from "node:assert/strict";
globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
const { makeQueue, AT_ONCE } = await import("../src/lib/uploads.js");
const tick = () => new Promise(r => setTimeout(r, 0)), refuse = (status, message, more) => Object.assign(new Error(message), { status, ...more });
// A server of our own: each request waits until the test answers it.
const setup = () => { const asked = [], timers = []; let state; const q = makeQueue({ send: x => new Promise((yes, no) => asked.push({ x, yes, no })), now: () => 0, later: (f, ms) => { timers.push({ f, ms }); return timers.length; }, stop() {} });
  q.subscribe(s => { state = s; }); return { q, asked, timers, names: want => state.items.filter(x => x.state === want).map(x => x.name), held: () => state.held, item: n => state.items.find(x => x.name === n) }; };
const files = n => Array.from({ length: n }, (_, i) => ({ name: "f" + (i + 1), file: {} }));

test("each file has its own request, two at a time, and the next goes when one ends", async () => {
  const { q, asked, names } = setup(); q.add(files(4)); assert.equal(asked.length, AT_ONCE); assert.deepEqual(names("waiting"), ["f3", "f4"]);
  asked[0].yes({ id: "a" }); asked[1].yes({ id: "b" }); await tick(); assert.equal(asked.length, 2, "read by the server, but not finished"); assert.deepEqual(names("reading"), ["f1", "f2"]);
  q.event({ id: "b", stage: "ready" }); assert.equal(asked.length, 3); assert.equal(asked[2].x.name, "f3"); q.event({ id: "a", stage: "failed" }); assert.equal(asked.length, 4);
});
test("an event goes to the file with its deck id, even if it comes before the answer", async () => {
  const { q, asked, item, names } = setup(); q.add(files(2)); q.event({ id: "b", stage: "reading", page: 3, of: 9 }); asked[0].yes({ id: "a" }); asked[1].yes({ id: "b" }); await tick();
  assert.deepEqual([item("f2").page, item("f2").of, item("f1").page], [3, 9, undefined]); q.event({ id: "someone-else", stage: "ready" }); assert.equal(names("reading").length, 2);
});
test("too many files: all of them wait for the time the server gives, and none is lost", async () => {
  const { q, asked, timers, names, held } = setup(); q.add(files(4)); asked[0].yes({ id: "a" }); asked[1].no(refuse(429, "You have added many files in the last hour.", { retryAfter: 600 })); await tick();
  assert.deepEqual(names("waiting"), ["f2", "f3", "f4"]); assert.equal(held().why, "You have added many files in the last hour."); assert.equal(held().until, 600_000); assert.equal(timers.at(-1).ms, 600_000);
  q.event({ id: "a", stage: "ready" }); assert.equal(asked.length, 2, "one that ends does not shorten the wait"); timers.at(-1).f(); assert.equal(held(), null); assert.deepEqual(asked.slice(2).map(a => a.x.name), ["f2", "f3"]);
});
test("two files are still being read: the next is sent as soon as one ends", async () => {
  const { q, asked, held } = setup(); q.add(files(2)); asked[0].yes({ id: "a" }); asked[1].no(refuse(429, "Two files are still being read.")); await tick(); assert.ok(held()); q.event({ id: "a", stage: "ready" }); assert.equal(held(), null); assert.equal(asked[2].x.name, "f2");
});
test("a file that is refused says why, the others go on, and it can be tried again or removed", async () => {
  const { q, asked, item, names } = setup(); q.add(files(3)); asked[0].no(refuse(400, "That type cannot be read.")); await tick(); assert.equal(item("f1").error, "That type cannot be read."); assert.equal(asked.length, 3);
  q.again(item("f1").key); assert.deepEqual(names("waiting"), ["f1"]); q.remove(item("f1").key); assert.equal(item("f1"), undefined); q.remove(item("f2").key); assert.ok(item("f2"), "one that is on its way stays");
});
test("a file added before says so and frees its place, and a missed event is made good from the decks", async () => {
  const { q, asked, item, names } = setup(); q.add(files(4)); asked[0].yes({ id: "a", duplicate: true, title: "Unit 3" }); await tick(); assert.equal(item("f1").state, "same"); assert.equal(asked.length, 3);
  asked[1].yes({ id: "b" }); asked[2].yes({ id: "c" }); await tick(); q.settle([{ _id: "b", status: "ready" }, { _id: "c", status: "stored" }]); assert.deepEqual(names("reading"), ["f3"]); assert.equal(asked[3].x.name, "f4");
});
