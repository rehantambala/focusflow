import assert from "node:assert/strict"; import { readFileSync, readdirSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { elapsedSince } from "../src/lib/session.js"; import { readDraft, writeDraft } from "../src/lib/testdraft.js";
const src = fileURLToPath(new URL("../src/", import.meta.url));

// The mock timer survives sleep: it is the wall clock, not a count of ticks.
assert.equal(elapsedSince(1000, 1000 + 2 * 3600e3), 7200);
assert.match(readFileSync(src + "screens/Test.jsx", "utf8"), /elapsedSince\(began\.current\)/);

// A sign-in that ends mid-paper keeps the answers: the draft is stored apart from the sign-in, which only removes the user.
const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
writeDraft(storage, { attempt: "a1", qs: [{ q: "q" }, { q: "r" }], i: 1, log: [{ right: true }], elapsed: 30 });
globalThis.localStorage = storage; const { session } = await import("../src/lib/api.js"); storage.setItem("ff.user", "{}"); session.clear();
assert.equal(readDraft(storage)?.log.filter(Boolean).length, 1);

// Two tabs: the later answer is what is kept; the server refuses a second submission of the same paper.
writeDraft(storage, { attempt: "a1", qs: [{ q: "q" }, { q: "r" }], i: 2, log: [{ right: true }, { right: false }], elapsed: 60 }); assert.equal(readDraft(storage).log.filter(Boolean).length, 2);

// No predicted rank or score is shown anywhere.
for (const f of readdirSync(src, { recursive: true }).filter(f => /\.jsx?$/.test(f))) assert.doesNotMatch(readFileSync(src + f, "utf8"), /predicted (rank|score|percentile)|your (rank|percentile)/i, f);

// Devanagari and Telugu get room between lines.
assert.match(readFileSync(src + "style.css", "utf8"), /data-script="indic"\][^{]*\{line-height:1\.6\}/);

// A flaky network: a read is tried three times before the message; a write is sent once.
let tries = 0;
globalThis.fetch = async () => { if (++tries < 3) throw new TypeError("dropped"); return new Response("[]", { status: 200 }); };
const { api } = await import("../src/lib/api.js");
await api("/decks"); assert.equal(tries, 3);
tries = 0; globalThis.fetch = async () => { tries++; throw new TypeError("dropped"); };
await assert.rejects(api("/review", { method: "POST", json: {} }), /could not be reached/); assert.equal(tries, 1);
