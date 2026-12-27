// Load on POST /api/ask through autocannon. usage: npx -y -p autocannon node load.mjs <port> <tokens.json> <corpus> <api pid> <agents pid> <seconds> <connections...>
import { readFileSync } from "node:fs"; import { execSync } from "node:child_process"; import { createRequire } from "node:module";
const bin = process.env.PATH.split(":").find(p => p.includes("_npx")), autocannon = createRequire(bin + "/../")("autocannon");
const [port, tokensFile, corpus, api, agents, seconds, ...levels] = process.argv.slice(2), tokens = JSON.parse(readFileSync(tokensFile)), Q = readFileSync(`${corpus}/questions.jsonl`, "utf8").trim().split("\n").map(l => JSON.parse(l)).filter(q => tokens[q.asker]);
const by = {}; for (const q of Q) (by[q.asker] ||= []).push(q.text); const who = Object.keys(by), requests = Array.from({ length: who.length * 7 }, (_, i) => { const o = who[i % who.length]; return { method: "POST", path: "/api/ask", headers: { "content-type": "application/json", authorization: "Bearer " + tokens[o] }, body: JSON.stringify({ question: by[o][Math.floor(i / who.length) % by[o].length] }) }; });
const ps = f => [api, agents].map(p => execSync(`ps -o ${f}= -p ${p}`).toString().trim()), cpu = () => ps("time").map(x => x.split(":").reduce((a, b) => a * 60 + +b, 0));
for (const c of levels.map(Number)) {
  while (+execSync("uptime").toString().match(/averages?: ([\d.]+)/)[1] >= 4) await new Promise(r => setTimeout(r, 5000));
  const load = execSync("uptime").toString().match(/averages?: ([\d.]+)/)[1], before = ps("rss"), t0 = cpu(); let next = 0; const ms = [];
  // each connection starts at its own place in the list, so that no account is asked for by all of them at once
  const r = await new Promise((ok, no) => { const run = autocannon({ url: `http://127.0.0.1:${port}`, connections: c, duration: +seconds, requests, setupClient: x => { const from = Math.floor(next++ * requests.length / c); x.setRequests([...requests.slice(from), ...requests.slice(0, from)]); } }, (e, x) => (e ? no(e) : ok(x))); run.on('response', (_, code, __, t) => { if (code === 200) ms.push(t); }); }); ms.sort((a, b) => a - b);
  const t1 = cpu(), st = r.statusCodeStats || {}; console.log(JSON.stringify({ connections: c, load, rps: +(r.requests.total / r.duration).toFixed(1), p50: r.latency.p50, p95: +ms[Math.floor(ms.length * .95)].toFixed(1), p99: r.latency.p99, statuses: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, v.count])), errors: r.errors, timeouts: r.timeouts, cores: { api: +((t1[0] - t0[0]) / r.duration).toFixed(2), agents: +((t1[1] - t0[1]) / r.duration).toFixed(2) }, rssKB: { before, after: ps("rss") } }));
  if (levels.length > 1) await new Promise(r => setTimeout(r, 35000)); // the limit of 30 questions a minute starts afresh
}
