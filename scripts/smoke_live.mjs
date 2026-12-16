// One small live check, run by hand against the local stack: one short text file, read by the model the stack is configured with.
// It spends real model calls (normally three: notes and questions, the second check, topic tags). The steps on screen are in docs/SMOKE.md.
//   node scripts/dev.mjs            in one terminal
//   node scripts/smoke_live.mjs     in another; API_URL defaults to http://localhost:4000
// The account (qa-…@example.com) is deleted at the end, also when a step fails. No key, password or token is printed.
import { randomBytes } from "node:crypto";
const BASE = (process.env.API_URL || "http://localhost:4000") + "/api", WAIT_S = 300;
const TEXT = `Process scheduling in an operating system

The scheduler decides which ready process runs next on the processor. A good policy balances throughput, turnaround time, waiting time and response time. Turnaround time is the time from the arrival of a process to its completion. Waiting time is turnaround time less the processor time the process needed.

First come, first served
Processes run in the order in which they arrive, and each keeps the processor until it finishes or waits for input or output. The method is simple, but a long process at the front makes every short process behind it wait. This is called the convoy effect.

Shortest job first
The process with the smallest processor burst runs next. For a fixed set of processes that are all available at the start, this order gives the lowest average waiting time. For example, bursts of 6, 3 and 1 milliseconds taken in the order 1, 3, 6 give waiting times of 0, 1 and 4, an average of 5/3 milliseconds. The next burst is not known in advance, so it is estimated, usually by an exponential average of earlier bursts. A long process may wait without limit if short ones keep arriving.

Round robin
Each process receives a fixed time quantum. When the quantum ends, the process is preempted and joins the back of the ready queue. With n processes and a quantum q, no process waits more than (n - 1)q for its next turn. A very large quantum makes round robin behave like first come, first served. A very small quantum spends much of the processor's time on context switches.

Priority scheduling
The process with the highest priority runs first. Low priority processes may starve. Ageing prevents this: the priority of a waiting process rises slowly with the time it has waited.

Context switching
When the processor changes from one process to another, the kernel saves the registers and program counter of the first in its process control block and loads those of the second. This time is overhead, because no user process makes progress during it.
`;
// How the last attempt ended, from the record kept with the failed file.
const reason = f => { if (!f) return "no outcome was recorded: restart the API and the agents service, which may be running older code";
  const a = f.last, how = a && (/^\d+$/.test(a.outcome) ? `HTTP ${a.outcome}` : a.outcome === "timeout" ? "timed out" : a.outcome);
  return f.error + (a ? ` Last attempt: ${how} after ${a.seconds} s (${a.model || "agents service"}).` : ""); };
let token = "", failed = 0;
const password = randomBytes(12).toString("base64url"), email = `qa-smoke-${Date.now()}@example.com`;
const say = (ok, step, note = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${step}${note ? `  (${note})` : ""}`); };
async function api(path, { method = "GET", json, form } = {}) {
  const r = await fetch(BASE + path, { method, headers: { ...(json && { "content-type": "application/json" }), ...(token && { authorization: "Bearer " + token }) }, body: json ? JSON.stringify(json) : form });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path} answered ${r.status}: ${d?.error || "no reason given"}`);
  return d;
}
async function main() {
  token = (await api("/auth/register", { method: "POST", json: { email, password, name: "QA Smoke" } })).token;
  await api("/me", { method: "PATCH", json: { exam: "GATE", language: "English", timezone: "Asia/Kolkata", examDate: new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10) } });
  say(true, "test account created", "GATE, exam in 60 days");

  const form = new FormData(); form.append("file", new Blob([TEXT], { type: "text/plain" }), "process-scheduling.txt");
  const began = Date.now(), seconds = () => ((Date.now() - began) / 1000).toFixed(1), { id } = await api("/upload", { method: "POST", form });
  say(true, "file uploaded", `${TEXT.length} characters`);
  let deck; do { await new Promise(r => setTimeout(r, 1000)); deck = (await api("/decks")).find(d => d._id === id); } while (deck?.status === "stored" && (Date.now() - began) / 1000 < WAIT_S);
  const took = seconds(), why = { failed: reason(deck?.failure), paused: `today's allowance is used up until ${deck?.pausedUntil}`, stored: `not finished after ${WAIT_S} seconds` }[deck?.status] || "";
  say(deck?.status === "ready", "ready", deck?.status === "ready" ? `${took} s` : `status ${deck?.status}: ${why}`);
  if (deck?.status === "ready") {
    say(!!deck.summary?.trim(), "summary present", `${deck.summary?.trim().length || 0} characters, ${deck.outline?.length || 0} sections`);
    say(deck.cards.length > 0, "cards present", `${deck.cards.length} cards, ${deck.mcqs.length} questions`);
    const tagged = deck.cards.filter(c => c.topicId).length;
    say(tagged > 0, "topic tags present", `${tagged} of ${deck.cards.length} cards filed under a syllabus chapter`);
    if (deck.progress?.error) say(false, "every part written", deck.progress.error);
  }
  await new Promise(r => setTimeout(r, 1500)); // the last call is recorded just after its answer is used
  const a = await api("/allowance");
  if (a.cut === undefined) say(false, "no answer cut off at the output limit", "not reported: restart the API and the agents service, which are running older code");
  else if (!a.used && !a.cut) console.log("SKIP  no answer cut off at the output limit  (not measured: no model call completed)");
  else say(a.cut === 0, "no answer cut off at the output limit", `${a.cut} cut off`);
  console.log(`\nModel calls used: ${a.used ?? "not reported"} completed, ${a.tried ?? "not reported"} tried.\nSeconds from upload to the end of the job: ${took}.`);
}
try { await main(); }
catch (e) { say(false, "run", e.cause ? `no answer from ${BASE}: is node scripts/dev.mjs running?` : e.message); }
finally {
  if (token) await api("/me", { method: "DELETE", json: { password } }).then(() => say(true, "test account deleted"), e => say(false, "test account deleted", `${e.message}; delete ${email} by hand`));
  process.exit(failed ? 1 : 0);
}
