// One small live check, run by hand against the local stack: one short text file, read by the model the stack is configured with.
// It spends real model calls (normally four: the summary, the quiz, the second check, topic tags). The steps on screen are in docs/SMOKE.md.
//   node scripts/dev.mjs            in one terminal
//   node scripts/smoke_live.mjs     in another; API_URL defaults to http://localhost:4000
//   node scripts/smoke_live.mjs --file a.pdf --file b.pdf   reads each real file and prints one table per file (spends real calls)
// The account (qa-…@example.com) is deleted at the end, also when a step fails. No key, password or token is printed.
import { randomBytes } from "node:crypto"; import { readFile } from "node:fs/promises"; import { basename } from "node:path";
const FILES = process.argv.flatMap((a, i, all) => (a === "--file" && all[i + 1] ? [all[i + 1]] : [])), FILE_WAIT_S = 3600, written = []; // written: every line printed, to check at the end that no key is in it
const log = console.log; console.log = (...a) => { const line = a.join(" "); written.push(line); log(line); };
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
// How the last attempt ended, from the upload's call records: the list of uploads does not send that to a browser.
const lastAttempt = async id => (await api(`/decks/${id}/calls`).catch(() => null))?.findLast?.(r => r.attempts?.length)?.attempts.at(-1);
const reason = (f, a) => { if (!f) return "no outcome was recorded: restart the API and the agents service, which may be running older code";
  const how = a && (/^\d+$/.test(a.outcome) ? `HTTP ${a.outcome}` : a.outcome === "timeout" ? "timed out" : a.outcome);
  return f.error + (a ? ` Last attempt: ${how} after ${a.seconds} s (${a.model || "agents service"}).` : ""); };
let token = "", failed = 0;
const password = randomBytes(12).toString("base64url"), email = `qa-smoke-${Date.now()}@example.com`;
const say = (ok, step, note = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${step}${note ? `  (${note})` : ""}`); };
async function api(path, { method = "GET", json, form } = {}) {
  const r = await fetch(BASE + path, { method, headers: { "x-want-token": "1", ...(json && { "content-type": "application/json" }), ...(token && { authorization: "Bearer " + token }) }, body: json ? JSON.stringify(json) : form });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path} answered ${r.status}: ${d?.error || "no reason given"}`);
  return d;
}
// Still working: stored, or ready with groups left to write and no failure recorded (the same test the API uses on restart).
const working = d => d?.status === "stored" || (d?.status === "ready" && d.progress?.done < d.progress?.of && !d.progress.error && !d.progress.failed?.length);
// Fewer groups written than the total, and the job is neither paused nor waiting for confirmation.
const short = d => d?.progress?.done < d?.progress?.of && d.status !== "paused" && d.status !== "confirm";
const at = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] : null; };
const fmtS = v => (v === null ? "n/a" : v.toFixed(1) + " s");
// One real file: upload it, wait for the end state, and print what it took.
async function oneFile(path) {
  const name = basename(path), form = new FormData(); form.append("file", new Blob([await readFile(path)]), name);
  const began = Date.now(), seconds = () => (Date.now() - began) / 1000, { id, duplicate } = await api("/upload", { method: "POST", form });
  if (duplicate) { console.log(`${name}: recognised as a file added before; no calls were made.`); return; }
  let deck, last = ""; do { await new Promise(r => setTimeout(r, 5000)); deck = (await api("/decks")).find(d => d._id === id);
    const line = `${deck?.status}${deck?.now?.group ? `, group ${deck.now.group} of ${deck.now.groups}` : ""}${deck?.now?.page ? `, page ${deck.now.page}` : ""}`; if (line !== last && working(deck)) { last = line; console.log(`  ${seconds().toFixed(0)} s: ${line}`); }
  } while (working(deck) && seconds() < FILE_WAIT_S);
  const total = seconds(), rows = await api(`/decks/${id}/calls`), tries = rows.flatMap(r => (r.attempts?.length ? r.attempts : [{ outcome: String(r.status || (r.ok ? 200 : "error")), model: r.model, seconds: r.ms / 1000 }]));
  const models = [...new Set(tries.map(t => t.model || "unknown"))], retries = {}; for (const t of tries) if (t.outcome !== "200") retries[t.outcome] = (retries[t.outcome] || 0) + 1;
  const done = Object.fromEntries(models.map(m => [m, rows.filter(r => r.ok && (r.model || "unknown") === m).length])), times = tries.map(t => t.seconds).filter(Number.isFinite), c = deck?.coverage, p = deck?.progress;
  const state = deck?.status === "ready" && short(deck) ? `Needs attention (${p.done} of ${p.of} groups written)` : deck?.status === "ready" ? ((c?.routes?.failed || 0) > 0 || (p && p.done < p.of) ? "Ready with gaps" : c?.covered === 0 ? "Needs attention (nothing read)" : "Ready") : deck?.status === "failed" ? `Needs attention: ${deck.failure?.error || "no reason recorded"}` : deck?.status === "paused" ? `Paused until ${deck.pausedUntil}` : `not finished after ${FILE_WAIT_S} s (${deck?.status})`;
  console.log(`\n${name}\n${"-".repeat(name.length)}`);
  console.log(`units by method   ${c ? `${c.total} ${c.unit}s: ${Object.entries(c.routes || {}).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(", ")}${c.left ? `, ${c.left} not chosen` : ""}` : "not reported"}`);
  console.log(`groups            ${p ? `${p.done} of ${p.of} written` : "not reported"}`);
  console.log(`calls per model   ${models.map(m => `${m}: ${tries.filter(t => (t.model || "unknown") === m).length} tried, ${done[m]} completed`).join("; ") || "none recorded"}`);
  console.log(`retries by status ${Object.entries(retries).map(([k, v]) => `${k}: ${v}`).join(", ") || "none"}`);
  console.log(`call time         p50 ${fmtS(at(times, 0.5))}, p95 ${fmtS(at(times, 0.95))} (${times.length} attempts)`);
  console.log(`cards kept        ${deck?.cards?.length ?? "not reported"}`);
  console.log(`end state         ${state}\ntotal time        ${total.toFixed(0)} s`);
  say(deck?.status === "ready" && !short(deck) && !working(deck), `${name} finished`, state);
}
async function main() {
  token = (await api("/auth/register", { method: "POST", json: { email, password, name: "QA Smoke", accept: true } })).token;
  await api("/me", { method: "PATCH", json: { exam: "GATE", language: "English", timezone: "Asia/Kolkata", examDate: new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10) } });
  say(true, "test account created", "GATE, exam in 60 days");

  if (FILES.length) { for (const f of FILES) await oneFile(f).catch(e => say(false, `${basename(f)}`, e.message)); return; }
  const form = new FormData(); form.append("file", new Blob([TEXT], { type: "text/plain" }), "process-scheduling.txt");
  const began = Date.now(), seconds = () => ((Date.now() - began) / 1000).toFixed(1), { id } = await api("/upload", { method: "POST", form });
  say(true, "file uploaded", `${TEXT.length} characters`);
  let deck; do { await new Promise(r => setTimeout(r, 1000)); deck = (await api("/decks")).find(d => d._id === id); } while (working(deck) && (Date.now() - began) / 1000 < WAIT_S);
  const took = seconds(), why = { failed: deck?.status === "failed" && reason(deck.failure, await lastAttempt(id)), paused: `today's allowance is used up until ${deck?.pausedUntil}`, stored: `not finished after ${WAIT_S} seconds`, ready: short(deck) || working(deck) ? `${deck.progress?.done} of ${deck.progress?.of} groups written` : "" }[deck?.status] || "";
  say(deck?.status === "ready" && !short(deck) && !working(deck), "ready", deck?.status === "ready" && !short(deck) && !working(deck) ? `${took} s` : `status ${deck?.status}: ${why}`);
  if (deck?.status === "ready") {
    say(!!deck.summary?.trim(), "summary present", `${deck.summary?.trim().length || 0} characters, ${deck.outline?.length || 0} sections`);
    say(deck.cards.length > 0, "cards present", `${deck.cards.length} cards, ${deck.mcqs.length} questions`);
    const tagged = deck.cards.filter(c => c.topicId).length;
    say(tagged > 0, "topic tags present", `${tagged} of ${deck.cards.length} cards filed under a syllabus chapter`);
    if (deck.progress?.error) say(false, "every part written", deck.progress.error);
  }
  if (deck?.progress && deck.status !== "paused" && deck.status !== "confirm") say(!short(deck) && !working(deck), "all groups written", `${deck.progress.done} of ${deck.progress.of} written`);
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
  const keys = written.join("\n").split("AIza").length - 1; console.log(`Key check: "AIza" appears ${keys} times in this log.`); if (keys) failed++;
  process.exit(failed ? 1 : 0);
}
