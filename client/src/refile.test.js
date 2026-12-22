// The older uploads are filed one at a time, and a change made during a run starts one more pass. node --test src/refile.test.js
import test from "node:test"; import assert from "node:assert/strict";

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const posts = []; let open = 0, most = 0;
globalThis.fetch = async url => {
  if (url === "/api/decks") return { ok: true, status: 200, headers: { get: () => null }, json: async () => [{ _id: "a", status: "ready" }, { _id: "b", status: "ready" }, { _id: "c", status: "failed" }] };
  posts.push(url); most = Math.max(most, ++open); await new Promise(r => setTimeout(r, 5)); open--;
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ filed: 2 }) };
};
const { refileAll, subscribe } = await import("./refile.js");

test("one upload at a time, and a second change waits its turn", async () => {
  let state; subscribe(s => { state = s; });
  const first = refileAll(), second = refileAll(); assert.equal(first, second); assert.equal(await first, 8);
  assert.equal(most, 1); assert.deepEqual(posts, ["a", "b", "a", "b"].map(x => `/api/decks/${x}/refile`)); assert.deepEqual([state.running, state.filed], [false, 8]);
});
