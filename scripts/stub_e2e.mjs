// The learner journey of e2e_live.mjs, run against a temporary database and a stand-in for the agents service, on spare ports.
// No model is called and the running app is not touched.   node scripts/stub_e2e.mjs
import { spawn } from "node:child_process"; import http from "node:http"; import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os"; import { join } from "node:path"; import { fileURLToPath } from "node:url"; import { randomBytes } from "node:crypto";
const root = fileURLToPath(new URL("..", import.meta.url)), base = 20000 + (process.pid % 2000), ports = { db: base, agents: base + 2001, api: base + 4002 };
const dir = await mkdtemp(join(tmpdir(), "ff-e2e-")), children = [];
const TOPICS = ["Entropy", "Enthalpy", "Equilibrium"];
const SUMMARY = { summary: "Stand-in summary.", outline: [{ heading: "Thermodynamics", points: ["Entropy"] }], tree: [], prequestions: [], covered: 100, total: 100,
  cards: Array.from({ length: 12 }, (_, i) => ({ topic: TOPICS[i % 3], q: `Card ${i + 1}?`, a: "An answer." })),
  mcqs: [0, 0, 0, 0, 1, 2].map((t, i) => ({ type: "mcq", topic: TOPICS[t], q: `Question ${i + 1}?`, options: ["a", "b", "c", "d"], answer: i % 4, explanation: "Because.", approaches: [] })) };
const stub = http.createServer((q, r) => { const chunks = []; q.on("data", c => chunks.push(c)); q.on("end", () => {
  const path = q.url.split("?")[0], body = (() => { try { return JSON.parse(Buffer.concat(chunks)); } catch { return {}; } })();
  const out = path === "/health" ? { ok: true, key: true, model: "stand-in", tagBatch: 80 } : path === "/extract" ? { pages: [{ n: 1, text: "Entropy of an isolated system never decreases. ".repeat(20), route: "local" }], weak: [] }
    : path === "/summarise" ? SUMMARY : path === "/tag" ? { tags: (body.cards || []).map((_, i) => ({ card: i, topicId: body.topics?.[i % 3]?.id })) } : { note: "A short stand-in note.", turns: [], status: "done" };
  r.writeHead(path === "/tag" && body.cards?.length > 80 ? 422 : 200, { "content-type": "application/json", "x-agent-call": JSON.stringify({ calls: 1, retries: 0, model: "stand-in" }) }); r.end(JSON.stringify(out)); }); });
const start = (cmd, args, env) => { const p = spawn(cmd, args, { cwd: root, env: { ...process.env, ...env }, stdio: "ignore" }); children.push(p); return p; };
const up = async (url, tries = 80) => { for (let i = 0; i < tries; i++) { try { if ((await fetch(url)).status < 600) return; } catch { /* not yet */ } await new Promise(r => setTimeout(r, 250)); } throw new Error("did not start: " + url); };
// What is real and what is not in this run, printed with the result so that a pass is not read as more than it is.
const REAL = "sign-up, upload and file store, MongoDB, cards and FSRS dates, marking, weak topics (analyst.js), both timetables (planner.js), account deletion";
const STUBBED = "agents service (PDF text, summary, outline, cards, questions, topic tags, plan note); no model, YouTube, Google or S3 is contacted";
let code = 1;
try {
  await new Promise(r => stub.listen(ports.agents, "127.0.0.1", r));
  start("mongod", ["--dbpath", dir, "--port", String(ports.db), "--bind_ip", "127.0.0.1", "--quiet"]);
  const MONGO_URL = `mongodb://127.0.0.1:${ports.db}/e2e`;
  start(process.execPath, ["server/index.js"], { PORT: String(ports.api), MONGO_URL, AGENTS_URL: `http://127.0.0.1:${ports.agents}`, AGENTS_TOKEN: "", S3_BUCKET: "", UPLOAD_DIR: join(dir, "up"),
    JWT_SECRET: randomBytes(32).toString("hex"), PWNED_CHECK: "false", NODE_ENV: "development", RATE_LIMIT_STORE: "" });
  await up(`http://127.0.0.1:${ports.api}/api/health`);
  const run = spawn(process.execPath, ["scripts/e2e_live.mjs"], { cwd: root, env: { ...process.env, API_URL: `http://127.0.0.1:${ports.api}`, MONGO_URL }, stdio: "inherit" });
  code = await new Promise(r => run.on("exit", r));
  console.log(`REAL  ${REAL}\nSTUB  ${STUBBED}`);
} catch (e) { console.error(e.message); }
finally { children.forEach(p => p.kill()); stub.close(); await new Promise(r => setTimeout(r, 800)); await rm(dir, { recursive: true, force: true }); }
process.exit(code ?? 1);
