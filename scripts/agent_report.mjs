// What the study agents have done, from the AgentCall records (kept for 90 days). No names, addresses or content are printed.
//   node scripts/agent_report.mjs      (uses MONGO_URL from the environment or .env)
import { createRequire } from "node:module"; import { fileURLToPath } from "node:url";
const require = createRequire(new URL("../server/package.json", import.meta.url)), mongoose = require("mongoose");
require("dotenv").config({ path: fileURLToPath(new URL("../.env", import.meta.url)), quiet: true });
await mongoose.connect(process.env.MONGO_URL || "mongodb://localhost:27017/focusflow", { serverSelectionTimeoutMS: 5000 });
const rows = await mongoose.connection.collection("agentcalls").find({}, { projection: { _id: 0, route: 1, ok: 1, calls: 1, retries: 1, fallback: 1, cached: 1, ms: 1, status: 1 } }).toArray();
await mongoose.disconnect();
const at = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] : 0);
const byAgent = new Map(); for (const r of rows) byAgent.set(r.route, [...(byAgent.get(r.route) || []), r]);
console.log(`${rows.length} record(s). "limits" counts refusals for the daily allowance or a provider's rate limit. Times are of requests that reached the service.`);
console.log("agent".padEnd(14) + ["requests", "model calls", "cache hits", "retries", "fallbacks", "failures", "limits", "p50 ms", "p95 ms"].map(h => h.padStart(12)).join(""));
for (const [route, list] of [...byAgent].sort()) {
  const times = list.filter(r => !r.cached && r.ms > 0).map(r => r.ms).sort((a, b) => a - b), sum = f => list.reduce((n, r) => n + (Number(f(r)) || 0), 0);
  console.log(String(route).padEnd(14) + [list.length, sum(r => r.calls), sum(r => !!r.cached), sum(r => r.retries), sum(r => !!r.fallback), sum(r => !r.ok), sum(r => r.status === 429), at(times, 0.5), at(times, 0.95)].map(v => String(v).padStart(12)).join(""));
}
