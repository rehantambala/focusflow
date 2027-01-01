// The learner journey of e2e_live.mjs, run against a temporary database and a stand-in for the agents service, on spare ports.
// No model is called and the running app is not touched.   node scripts/stub_e2e.mjs
// With "studyplan" it serves the built client too, and runs tests/browser/studyplan.py in place of the journey.   npm --prefix client run build && node scripts/stub_e2e.mjs studyplan
import { spawn } from "node:child_process"; import http from "node:http"; import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os"; import { join } from "node:path"; import { fileURLToPath } from "node:url"; import { randomBytes } from "node:crypto";
const root = fileURLToPath(new URL("..", import.meta.url)), base = 20000 + (process.pid % 2000), ports = { db: base, agents: base + 2001, api: base + 4002, web: base + 6003 }, plan = process.argv[2] === "studyplan";
const dir = await mkdtemp(join(tmpdir(), "ff-e2e-")), children = [];
const TOPICS = ["Entropy", "Enthalpy", "Equilibrium"];
const SUMMARY = { summary: "Stand-in summary.", outline: [{ heading: "Thermodynamics", points: ["Entropy"] }], tree: [], prequestions: [], covered: 100, total: 100,
  cards: Array.from({ length: 12 }, (_, i) => ({ topic: TOPICS[i % 3], q: `Card ${i + 1}?`, a: "An answer." })),
  mcqs: [0, 0, 0, 0, 1, 2].map((t, i) => ({ type: "mcq", topic: TOPICS[t], q: `Question ${i + 1}?`, options: ["a", "b", "c", "d"], answer: i % 4, explanation: "Because.", approaches: [] })) };
// The search index in this stand-in: every passage of the allowed uploads that shares a word with the question.
const files = new Map(), wordsOf = s => String(s).toLowerCase().match(/[a-z]{4,}/g) || [];
const notes = { "/passages": b => ({ made: "stand-in", passages: b.pages.map(p => ({ page: p.n, text: p.text, vector: Buffer.alloc(768).toString("base64") })) }),
  "/index": b => { files.set(`${b.account} ${b.deck}`, b.passages); return { passages: b.passages.length }; }, "/index/remove": b => { for (const k of files.keys()) if (k.startsWith(b.deck ? `${b.account} ${b.deck}` : b.account)) files.delete(k); return { removed: true }; },
  "/search": b => { const inside = b.allowed.filter(d => files.has(`${b.account} ${d}`)), rows = inside.flatMap(d => files.get(`${b.account} ${d}`).map(p => ({ deck: d, page: p.page, text: p.text })));
    const hits = rows.filter(h => wordsOf(b.question).some(w => wordsOf(h.text).includes(w))).slice(0, b.top).map((h, i) => ({ ...h, score: 2 / (61 + i) })); return { hits, searched: { decks: inside.length, passages: rows.length }, missing: b.allowed.filter(d => !inside.includes(d)) }; },
  "/check-answer": b => ({ verdict: b.typed.includes("partly") ? "partly" : "wrong", missing: "What the card says." }),
  "/answer": b => ({ found: true, answer: "A stand-in answer.", quotes: [{ passage: 1, quote: b.passages[0].slice(0, 46) }] }) };
const stub = http.createServer((q, r) => { const chunks = []; q.on("data", c => chunks.push(c)); q.on("end", () => {
  const path = q.url.split("?")[0], body = (() => { try { return JSON.parse(Buffer.concat(chunks)); } catch { return {}; } })();
  const out = notes[path] ? notes[path](body) : path === "/health" ? { ok: true, key: true, model: "stand-in", tagBatch: 80 } : path === "/extract" ? { pages: [{ n: 1, text: "Entropy of an isolated system never decreases. ".repeat(20), route: "local" }], weak: [] }
    : path === "/summarise" ? SUMMARY : path === "/tag" ? { tags: (body.cards || []).map((_, i) => ({ card: i, topicId: body.topics?.[i % 3]?.id })) } : path === "/explain-plan" ? { found: body.weakTopics.slice(0, 5).map(t => ({ id: t.id, reason: `${t.correct} of ${t.attempts} were right.` })), order: [{ id: body.weakTopics[0].id, date: body.days.at(-1).date, reason: "A stand-in reason." }] } : { status: "done" };
  r.writeHead(path === "/tag" && body.cards?.length > 80 ? 422 : 200, { "content-type": "application/json", "x-agent-call": JSON.stringify({ calls: 1, retries: 0, model: "stand-in" }) }); r.end(JSON.stringify(out)); }); });
const start = (cmd, args, env) => { const p = spawn(cmd, args, { cwd: root, env: { ...process.env, ...env }, stdio: "ignore" }); children.push(p); return p; };
const up = async (url, tries = 80) => { for (let i = 0; i < tries; i++) { try { if ((await fetch(url)).status < 600) return; } catch { /* not yet */ } await new Promise(r => setTimeout(r, 250)); } throw new Error("did not start: " + url); };
// What is real and what is not in this run, printed with the result so that a pass is not read as more than it is.
const REAL = "sign-up, the state of the search index and its allow-list, upload and file store, MongoDB, cards and FSRS dates, marking, weak topics (analyst.js), both timetables (planner.js), account deletion";
const STUBBED = "agents service (PDF text, summary, outline, cards, questions, topic tags, explanation, search, answer and the check of a typed card answer); no model, YouTube, Google or S3 is contacted";
let code = 1;
try {
  await new Promise(r => stub.listen(ports.agents, "127.0.0.1", r));
  start("mongod", ["--dbpath", dir, "--port", String(ports.db), "--bind_ip", "127.0.0.1", "--quiet"]);
  const MONGO_URL = `mongodb://127.0.0.1:${ports.db}/e2e`;
  start(process.execPath, ["server/index.js"], { PORT: String(ports.api), MONGO_URL, AGENTS_URL: `http://127.0.0.1:${ports.agents}`, AGENTS_TOKEN: "", S3_BUCKET: "", UPLOAD_DIR: join(dir, "up"),
    JWT_SECRET: randomBytes(32).toString("hex"), PWNED_CHECK: "false", OPEN_EXAMS: "University semester,GATE,JEE,NEET,Other", NODE_ENV: "development", RATE_LIMIT_STORE: "" });
  await up(`http://127.0.0.1:${ports.api}/api/health`);
  if (plan) { start(process.execPath, [join(root, "client/node_modules/vite/bin/vite.js"), "preview", join(root, "client"), "--host", "127.0.0.1", "--port", String(ports.web), "--strictPort"], { API_PORT: String(ports.api) }); await up(`http://127.0.0.1:${ports.web}/`); }
  const run = plan ? spawn(join(root, "tests/browser/.venv/bin/python"), ["tests/browser/studyplan.py"], { cwd: root, env: { ...process.env, BASE: `http://127.0.0.1:${ports.web}` }, stdio: "inherit" }) : spawn(process.execPath, ["scripts/e2e_live.mjs"], { cwd: root, env: { ...process.env, API_URL: `http://127.0.0.1:${ports.api}`, MONGO_URL }, stdio: "inherit" });
  code = await new Promise(r => run.on("exit", r));
  console.log(`REAL  ${REAL}\nSTUB  ${STUBBED}`);
} catch (e) { console.error(e.message); }
finally { children.forEach(p => p.kill()); stub.close(); await new Promise(r => setTimeout(r, 800)); await rm(dir, { recursive: true, force: true }); }
process.exit(code ?? 1);
