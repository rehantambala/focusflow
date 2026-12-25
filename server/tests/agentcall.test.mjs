// What the API does around one job for the agents: it records the cost and passes on "retrying". The agents service is a stand-in on a local port.
import http from "node:http"; import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { standInCounters } from "./counters.mjs";
const seen = []; let status = { status: "running" }, answer = { code: 200, cost: { calls: 3, retries: 2, fallback: false, model: "main" } };
const fake = http.createServer((q, r) => { seen.push({ url: q.url, job: q.headers["x-job-id"], token: q.headers["x-agents-token"] });
  const send = (code, body, headers = {}) => { r.writeHead(code, { "content-type": "application/json", ...headers }); r.end(JSON.stringify(body)); };
  if (q.url.startsWith("/jobs/")) return send(200, status);
  setTimeout(() => send(answer.code, answer.code === 200 ? answer.body || { ok: 1 } : { detail: "It failed." }, { "x-agent-call": JSON.stringify(answer.cost), ...(answer.limit && { "x-agent-limit": answer.limit }) }), 120); });
let agents, AgentCall, Deck, User, Allowance, keyOfPerson, counters; const rows = [];
before(async () => { await new Promise(r => fake.listen(0, "127.0.0.1", r));
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4), AGENTS_TOKEN: "test-agents-token-12345", AGENTS_URL: `http://127.0.0.1:${fake.address().port}`, AGENTS_POLL_MS: "20" });
  ({ agents, AgentCall, Deck, User, Allowance, keyOfPerson } = await import("../index.js")); counters = standInCounters(Allowance); AgentCall.create = async d => { rows.push(d); };
  const q = v => { const o = { sort: () => o, select: () => o, lean: async () => v() }; return o; };
  User.findById = id => q(() => ({ _id: id, email: `${id}@example.com` }));
  AgentCall.findOne = f => q(() => rows.filter(x => x.user === f.user && x.hash === f.hash && x.ok && x.cached === false).at(-1) || null);
  AgentCall.find = f => q(() => rows.filter(x => x.user === f.user)); });
after(() => new Promise(r => fake.close(r)));

test("each new retry is passed on once, and the cost is recorded", async () => {
  status = { status: "retrying", attempt: 2, of: 8 }; const told = [];
  assert.deepEqual(await agents("/summarise", {}, { uid: "u1", retrying: n => told.push(n) }), { ok: 1 });
  assert.deepEqual(told, [{ attempt: 2, of: 8 }]);
  const post = seen.find(x => x.url === "/summarise"), polls = seen.filter(x => x.url.startsWith("/jobs/"));
  assert.ok(post.job && polls.length && polls.every(p => p.url === "/jobs/" + post.job && p.token === process.env.AGENTS_TOKEN));
  const { ms, job, hash, deck: _deck, output, cached, ...row } = rows.at(-1); assert.deepEqual([hash.length, output, cached], [64, { ok: 1 }, false]); assert.equal(job, post.job); assert.ok(ms >= 100);
  assert.deepEqual(row, { user: "u1", route: "/summarise", ok: true, calls: 3, retries: 2, fallback: false, model: "main", status: 200 });
});

test("a job that used the fallback and still failed is recorded as such", async () => {
  status = { status: "running" }; answer = { code: 502, cost: { calls: 9, retries: 8, fallback: true, model: "spare" } };
  await assert.rejects(agents("/plan", {}, { uid: "u2" }), /It failed\./);
  assert.equal(rows.at(-1).ok, false); assert.equal(rows.at(-1).fallback, true); assert.equal(rows.at(-1).model, "spare");
});

test("the same request again is answered from the stored result, with no call and its upload recorded", async () => {
  answer = { code: 200, cost: { calls: 2 } };
  await agents("/summarise", { text: "one" }, { uid: "u3", deck: "d1" });
  const sent = seen.filter(x => x.url === "/summarise").length;
  assert.deepEqual(await agents("/summarise", { text: "one" }, { uid: "u3", deck: "d2" }), { ok: 1 });
  assert.equal(seen.filter(x => x.url === "/summarise").length, sent);
  assert.deepEqual([rows.at(-2).deck, rows.at(-2).calls, rows.at(-1).deck, rows.at(-1).calls, rows.at(-1).cached], ["d1", 2, "d2", 0, true]);
  await agents("/summarise", { text: "two" }, { uid: "u3" }); await agents("/summarise", { text: "one" }, { uid: "u4" }); // other material, or another person
  assert.equal(seen.filter(x => x.url === "/summarise").length, sent + 2);
});

test("a failed job is not kept and does not use the allowance; completed calls do, and the attempts cap stops abuse", async () => {
  answer = { code: 502, cost: { calls: 60 } };
  await assert.rejects(agents("/summarise", { text: "three" }, { uid: "u5" }), /It failed/);
  assert.equal(rows.at(-1).output, undefined);
  answer = { code: 200, cost: { calls: 1 } }; // the failure above does not count towards the 60 completed calls
  assert.deepEqual(await agents("/summarise", { text: "four" }, { uid: "u5" }), { ok: 1 });
  assert.deepEqual((({ used, tried }) => [used, tried])(counters.rows.get(keyOfPerson("u5@example.com"))), [1, 61]); counters.spend(keyOfPerson("u5@example.com"), 60); // 60 completed today
  const sent = seen.filter(x => x.url === "/summarise").length;
  const e = await agents("/summarise", { text: "five" }, { uid: "u5" }).catch(x => x);
  assert.match(e.message, /Today's allowance for the study agents is used up/); assert.equal(e.by, "ours"); assert.ok(e.resetAt > new Date());
  assert.equal(seen.filter(x => x.url === "/summarise").length, sent);
  assert.equal(rows.at(-1).limit, "ours");
  counters.spend(keyOfPerson("u6@example.com"), 0, 180); // 180 failed attempts, none completed
  await assert.rejects(agents("/summarise", { text: "six" }, { uid: "u6" }), /allowance/);
});

test("Gemini's per-day quota pauses with Gemini's reset time, and is recorded as Gemini's", async () => {
  answer = { code: 429, cost: { calls: 2, spent: ["main", "spare"] }, limit: "gemini-day" };
  const e = await agents("/summarise", { text: "seven" }, { uid: "u7" }).catch(x => x);
  assert.equal(e.by, "gemini"); assert.deepEqual(e.models, ["main", "spare"], "both models are named"); assert.match(e.message, /Gemini's daily allowance is used up/);
  const pacific = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(e.resetAt);
  assert.equal(pacific, "00:00"); assert.equal(rows.at(-1).limit, "gemini-day");
  answer = { code: 429, cost: { calls: 5 }, limit: "gemini-rate" }; // refused for now: an ordinary failure, with its cause recorded
  const f = await agents("/summarise", { text: "eight" }, { uid: "u7" }).catch(x => x);
  assert.equal(f.by, undefined); assert.equal(rows.at(-1).limit, "gemini-rate");
});

test("a place in the agents' model queue is passed on, once for each change", async () => {
  status = { status: "queued", ahead: 2 }; answer = { code: 200, cost: { calls: 1 } }; const told = [];
  await agents("/summarise", { n: "queued" }, { uid: "uq", retrying: n => told.push(n) });
  assert.deepEqual(told, [{ queued: 2 }]);
});

test("each attempt is recorded with its seconds, outcome and model, and the last one goes with the failure", async () => {
  status = { status: "running" }; const attempts = [{ seconds: 1.2, outcome: "503", model: "main" }, { seconds: 90, outcome: "timeout", model: "spare" }];
  answer = { code: 504, cost: { calls: 2, attempts } };
  const e = await agents("/summarise", { n: "attempts" }, { uid: "ua" }).catch(x => x);
  assert.equal(e.constructor.name, "ServiceError"); assert.deepEqual(e.last, attempts[1]); assert.deepEqual(rows.at(-1).attempts, attempts);
  answer = { code: 429, cost: {} }; // refused before any call to the model: the request to the service is the attempt
  const f = await agents("/summarise", { n: "full" }, { uid: "ua" }).catch(x => x);
  assert.equal(f.constructor.name, "ServiceError"); assert.equal(f.last.outcome, "429"); assert.equal(f.last.model, undefined); assert.deepEqual(rows.at(-1).attempts, [f.last]);
  const real = globalThis.fetch;
  try {
    for (const [name, outcome] of [["TimeoutError", "timeout"], ["TypeError", "no connection"]]) {
      globalThis.fetch = async () => { throw Object.assign(new Error("x"), { name }); };
      const g = await agents("/summarise", { n: name }, { uid: "ua" }).catch(x => x); assert.equal(g.last.outcome, outcome); assert.equal(rows.at(-1).attempts[0].outcome, outcome);
    }
  } finally { globalThis.fetch = real; }
  answer = { code: 422, cost: {} }; // only a refusal from the reader is about the file
  assert.equal((await agents("/extract?ext=pdf", null, { uid: "ua", raw: Buffer.from("x"), free: true }).catch(x => x)).constructor.name, "FileError");
  assert.equal((await agents("/summarise", { n: "bad" }, { uid: "ua" }).catch(x => x)).constructor.name, "UserError");
});

test("tags made without the model are passed on, but a failed model call behind them is not a completed call and is asked again", async () => {
  const body = { tags: [{ card: 0, topicId: "u1" }], partial: true }; status = { status: "running" }; answer = { code: 200, cost: { calls: 4 }, body };
  assert.deepEqual(await agents("/tag", { n: 1 }, { uid: "ut" }), body); assert.deepEqual([rows.at(-1).ok, rows.at(-1).calls], [false, 4]);
  answer = { code: 200, cost: { calls: 0 }, body: { tags: body.tags } };
  assert.deepEqual(await agents("/tag", { n: 1 }, { uid: "ut" }), { tags: body.tags }); assert.deepEqual([rows.at(-1).ok, rows.at(-1).calls, rows.at(-1).cached], [true, 0, false]);
});

test("token counts are added to the upload by stage and logged as numbers; counts that are not sent do no harm", async () => {
  const kept = [], lines = [], log = console.log, update = Deck.updateOne; Deck.updateOne = async (f, u) => { kept.push([f, u]); };
  console.log = (...a) => lines.push(a.join(" ")); status = { status: "running" };
  try {
    answer = { code: 200, cost: { calls: 2, usage: [{ prompt: 100, output: 20, thinking: 7, cached: 5 }, { prompt: 50, note: "secret words" }] } };
    await agents("/summarise", { n: "usage" }, { uid: "uz", deck: "d9" });
    answer = { code: 200, cost: { calls: 1 } }; await agents("/check", { n: "none" }, { uid: "uz", deck: "d9" }); // a service that sends no counts
  } finally { console.log = log; Deck.updateOne = update; }
  assert.deepEqual(kept, [[{ _id: "d9" }, { $inc: { "usage.summarise.calls": 2, "usage.summarise.prompt": 150, "usage.summarise.output": 20, "usage.summarise.thinking": 7, "usage.summarise.cached": 5 } }]]);
  assert.deepEqual(lines, ["usage deck=d9 stage=summarise calls=2 prompt=150 output=20 thinking=7 cached=5"]);
});
