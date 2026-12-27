// The API over one corpus: loads its accounts and uploads into a scratch database, then either measures 500 questions one after another, or serves.
// usage: node api.mjs <repo> <corpus> <map.json> measure [n] | serve <port> <tokens.json>
import { readFileSync, writeFileSync } from "node:fs"; import { performance } from "node:perf_hooks";
process.env.FOCUSFLOW_TEST = "1"; process.env.NOTES_INDEX = "on"; const [repo, corpus, mapFile, mode, a, b] = process.argv.slice(2);
const { default: mongoose } = await import(`${repo}/server/node_modules/mongoose/index.js`), app = await import(`${repo}/server/index.js`); await mongoose.connect(process.env.MONGO_URL); await Promise.all(Object.values(mongoose.models).map(m => m.init().catch(() => {})));
const map = JSON.parse(readFileSync(mapFile)), held = JSON.parse(readFileSync(`${corpus}/owners.json`));
if (!(await app.Deck.countDocuments({}))) for (const [o, docs] of Object.entries(held)) {
  await app.User.create({ _id: map.owners[o], email: `qa-${o.toLowerCase()}@example.com`, exam: "Other" });
  if (docs.length) await app.Deck.insertMany(docs.map(d => ({ _id: map.docs[d], user: map.owners[o], title: d, status: "ready", cards: [], mcqs: [], notesIndex: { state: "ready", run: "r", passages: 3 } }))); }
const token = async o => app.issue({ cookie() {} }, await app.User.findById(map.owners[o])).token;
await new Promise(r => app.server.listen(mode === "serve" ? +a : 0, "127.0.0.1", r)); const base = `http://127.0.0.1:${app.server.address().port}`;
if (mode === "serve") { const t = {}; for (const o of Object.keys(held).filter(o => held[o].length)) t[o] = await token(o); writeFileSync(b, JSON.stringify(t)); console.log("ready", process.pid); }
else {
  const n = +a || 500, from = +(b || 0), rawFile = process.argv[8]; let Q = readFileSync(`${corpus}/questions.jsonl`, "utf8").trim().split("\n").map(l => JSON.parse(l)).filter(q => held[q.asker].length); let s = 5; for (let i = Q.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) % 2147483648; const j = s % (i + 1); [Q[i], Q[j]] = [Q[j], Q[i]]; }
  Q = Array.from({ length: n }, (_, i) => Q[(from + i) % Q.length]); const tokens = {}, times = { "allow-list": [], total: [] }, status = {}; for (const o of new Set(Q.map(q => q.asker))) tokens[o] = await token(o);
  const send = q => fetch(base + "/api/ask", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + tokens[q.asker] }, body: JSON.stringify({ question: q.text }) });
  for (const o of Object.keys(tokens)) await (await send({ asker: o, text: "warm" })).text(); // vectors ready, as after an account's first question
  for (const q of Q) { let t = performance.now(); await app.Deck.find({ user: map.owners[q.asker] }).select("_id notesIndex").lean(); times["allow-list"].push(performance.now() - t);
    t = performance.now(); const r = await send(q); await r.text(); status[r.status] = (status[r.status] || 0) + 1; if (r.status === 200) times.total.push(performance.now() - t); }
  if (rawFile) { const { appendFileSync } = await import('node:fs'); appendFileSync(rawFile, JSON.stringify(times) + '\n'); }
  const at = (x, p) => +x.sort((i, j) => i - j)[Math.min(x.length - 1, Math.floor(x.length * p))]?.toFixed(2); console.log(JSON.stringify(Object.fromEntries(Object.entries(times).map(([k, x]) => [k, [at(x, .5), at(x, .95), at(x, .99)]]))), "ms p50 p95 p99, statuses", JSON.stringify(status)); await mongoose.connection.close(); process.exit(0); }
