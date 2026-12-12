// What the API does around one job for the agents: it records the cost and passes on "retrying". The agents service is a stand-in on a local port.
import http from "node:http"; import test, { before, after } from "node:test"; import assert from "node:assert/strict";
const seen = []; let status = { status: "running" }, answer = { code: 200, cost: { calls: 3, retries: 2, fallback: false, model: "main" } };
const fake = http.createServer((q, r) => { seen.push({ url: q.url, job: q.headers["x-job-id"], token: q.headers["x-agents-token"] });
  const send = (code, body, headers = {}) => { r.writeHead(code, { "content-type": "application/json", ...headers }); r.end(JSON.stringify(body)); };
  if (q.url.startsWith("/jobs/")) return send(200, status);
  setTimeout(() => send(answer.code, answer.code === 200 ? { ok: 1 } : { detail: "It failed." }, { "x-agent-call": JSON.stringify(answer.cost) }), 120); });
let agents, AgentCall; const rows = [];
before(async () => { await new Promise(r => fake.listen(0, "127.0.0.1", r));
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4), AGENTS_TOKEN: "test-agents-token-12345", AGENTS_URL: `http://127.0.0.1:${fake.address().port}`, AGENTS_POLL_MS: "20" });
  ({ agents, AgentCall } = await import("../index.js")); AgentCall.create = async d => { rows.push(d); }; });
after(() => new Promise(r => fake.close(r)));

test("each new retry is passed on once, and the cost is recorded", async () => {
  status = { status: "retrying", attempt: 2, of: 8 }; const told = [];
  assert.deepEqual(await agents("/summarise", {}, { uid: "u1", retrying: n => told.push(n) }), { ok: 1 });
  assert.deepEqual(told, [{ attempt: 2, of: 8 }]);
  const post = seen.find(x => x.url === "/summarise"), polls = seen.filter(x => x.url.startsWith("/jobs/"));
  assert.ok(post.job && polls.length && polls.every(p => p.url === "/jobs/" + post.job && p.token === process.env.AGENTS_TOKEN));
  const { ms, job, ...row } = rows.at(-1); assert.equal(job, post.job); assert.ok(ms >= 100);
  assert.deepEqual(row, { user: "u1", route: "/summarise", ok: true, calls: 3, retries: 2, fallback: false, model: "main" });
});

test("a job that used the fallback and still failed is recorded as such", async () => {
  status = { status: "running" }; answer = { code: 502, cost: { calls: 9, retries: 8, fallback: true, model: "spare" } };
  await assert.rejects(agents("/plan", {}, { uid: "u2" }), /It failed\./);
  assert.equal(rows.at(-1).ok, false); assert.equal(rows.at(-1).fallback, true); assert.equal(rows.at(-1).model, "spare");
});
