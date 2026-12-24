// The older uploads are filed one at a time, and a change made during a run starts one more pass. node --test tests/refile.test.js
import test from "node:test"; import assert from "node:assert/strict";

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const posts = []; let open = 0, most = 0, answer = () => [200, { filed: 2, unfiled: 1 }];
globalThis.fetch = async url => {
  if (url === "/api/decks") return { ok: true, status: 200, headers: { get: () => null }, json: async () => [{ _id: "a", status: "ready" }, { _id: "b", status: "ready" }, { _id: "c", status: "failed" }] };
  posts.push(url); most = Math.max(most, ++open); await new Promise(r => setTimeout(r, 5)); open--;
  const [status, body] = answer(url); return { ok: status < 400, status, headers: { get: () => null }, json: async () => body };
};
const { refileAll, subscribe } = await import("../src/lib/refile.js");

test("one upload at a time, and a second change waits its turn", async () => {
  let state; subscribe(s => { state = s; });
  const first = refileAll(), second = refileAll(); assert.equal(first, second); assert.equal(await first, 8);
  assert.equal(most, 1); assert.deepEqual(posts, ["a", "b", "a", "b"].map(x => `/api/decks/${x}/refile`)); assert.deepEqual([state.running, state.filed, state.of], [false, 4, 6]);
});

test("a failed upload is counted and the run goes on; a used-up allowance or a 429 ends it", async () => {
  let state; subscribe(s => { state = s; });
  for (const [first, tried, failed] of [[[503, {}], 2, 1], [[200, { filed: 0, unfiled: 3, exhausted: true }], 1, 0], [[429, {}], 1, 0]]) {
    posts.length = 0; answer = url => (url.includes("/a/") ? first : [200, { filed: 1, unfiled: 0 }]); await refileAll();
    assert.deepEqual([posts.length, state.failed, state.running], [tried, failed, false]);
  }
});
