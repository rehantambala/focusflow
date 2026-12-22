// What scripts/smoke_live.mjs prints, run against a stand-in for the API. No model, database or agents service is used.
import http from "node:http"; import test from "node:test"; import assert from "node:assert/strict"; import { spawn } from "node:child_process"; import { fileURLToPath } from "node:url";
const script = fileURLToPath(new URL("../../scripts/smoke_live.mjs", import.meta.url));
async function smoke(deck, allowance, calls) {
  const api = http.createServer((q, r) => { q.resume(); const path = q.url.replace("/api", "");
    const out = path === "/auth/register" ? { token: "t" } : path === "/upload" ? { id: "d1" } : path === "/decks" ? [{ _id: "d1", cards: [], mcqs: [], ...deck }] : path === "/allowance" ? allowance : path === "/decks/d1/calls" ? calls : {};
    r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify(out)); });
  await new Promise(r => api.listen(0, "127.0.0.1", r));
  try { const p = spawn(process.execPath, [script], { env: { ...process.env, API_URL: `http://127.0.0.1:${api.address().port}` } }); let out = ""; p.stdout.on("data", x => (out += x));
    const code = await new Promise(r => p.on("close", r)); return { out, code };
  } finally { api.closeAllConnections(); api.close(); }
}
test("a failed file prints its last outcome, and the cut-off check is not measured when no call completed", async () => {
  const { out, code } = await smoke({ status: "failed", failure: { cause: "service", error: "The study agents did not answer in time." } }, { used: 0, tried: 5, cut: 0 }, [{ attempts: [{ seconds: 90, outcome: "timeout", model: "main" }] }]);
  assert.equal(code, 1); assert.match(out, /FAIL {2}ready .*Last attempt: timed out after 90 s \(main\)\./); assert.doesNotMatch(out, /terminals/);
  assert.match(out, /not measured/); assert.doesNotMatch(out, /PASS {2}no answer cut off/);
});
test("the cut-off check is reported once a call has completed", async () => {
  const { out } = await smoke({ status: "failed", failure: { error: "It failed." } }, { used: 1, tried: 2, cut: 0 }, [{ attempts: [{ seconds: 3, outcome: "503", model: "main" }] }]);
  assert.match(out, /PASS {2}no answer cut off/); assert.doesNotMatch(out, /not measured/); assert.match(out, /HTTP 503 after 3 s/);
});
