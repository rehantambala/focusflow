// Starts the agents service, the API server and the client together, and prints where each one is. Ctrl+C stops all three and whatever they started.
// Usage (from the project root):  node scripts/dev.mjs
// First time: pip install -r agents/requirements.txt, then npm install in server/ and client/.
// Other ports, for a second copy:  AGENTS_PORT=8101 PORT=4100 CLIENT_PORT=5180 node scripts/dev.mjs
import { spawn, spawnSync } from "node:child_process"; import { existsSync, readFileSync } from "node:fs"; import { connect } from "node:net"; import { join } from "node:path"; import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url)), win = process.platform === "win32";
if (!existsSync(join(root, ".env"))) { console.error("No .env file. Copy .env.example to .env and set GEMINI_API_KEY first."); process.exit(1); }
const venv = ["agents/.venv", ".venv"].map(d => join(root, d)).find(existsSync);
const py = venv ? join(venv, win ? "Scripts/python.exe" : "bin/python") : win ? "python" : "python3";
const ports = { agents: Number(process.env.AGENTS_PORT) || 8001, server: Number(process.env.PORT) || 4000, client: Number(process.env.CLIENT_PORT) || 5173 };

const answers = (port, host) => new Promise(done => { const s = connect({ port, host }); const end = v => { s.destroy(); done(v); }; s.once("connect", () => end(true)); s.once("error", () => end(false)); s.setTimeout(1000, () => end(false)); });
// Who holds a port and since when, so that an old copy of a service is not taken for the new one. Nothing is stopped from here.
const holder = port => {
  if (win) return `To find it: netstat -ano | findstr :${port}, then taskkill /PID <pid>`;
  const run = (cmd, args) => String(spawnSync(cmd, args, { encoding: "utf8" }).stdout || "").trim(), look = `lsof -nP -iTCP:${port} -sTCP:LISTEN`;
  const pids = run("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"]).split(/\s+/).filter(Boolean);
  if (!pids.length) return `To find it: ${look}, then kill <pid>`;
  return pids.map(pid => `  held by pid ${pid}, started ${run("ps", ["-o", "lstart=", "-p", pid]) || "at an unknown time"}\n  to check: ${look}\n  to stop it: kill ${pid}`).join("\n");
};
const busy = [];
for (const [name, port] of Object.entries(ports)) if (await answers(port, "127.0.0.1") || await answers(port, "::1")) busy.push(`Port ${port} (${name}) is already in use.\n${holder(port)}`);
if (busy.length) { console.error([...busy, "Stop the program using it, or choose other ports with AGENTS_PORT, PORT and CLIENT_PORT. Nothing was started."].join("\n")); process.exit(1); }

const env = { ...process.env, PORT: String(ports.server), API_PORT: String(ports.server), ...(process.env.AGENTS_PORT && { AGENTS_URL: `http://127.0.0.1:${ports.agents}` }) };
const jobs = [
  ["agents", py, ["-m", "uvicorn", "service:app", "--host", "127.0.0.1", "--port", String(ports.agents)], join(root, "agents")],
  ["server", win ? "npm.cmd" : "npm", ["run", "dev"], join(root, "server")],
  ["client", win ? "npm.cmd" : "npm", ["run", "dev", "--", "--port", String(ports.client), "--strictPort"], join(root, "client")],
];
// Each job leads its own process group, so that stopping the group also stops what npm and Python started under it.
const kids = jobs.map(([name, cmd, args, cwd]) => { const p = spawn(cmd, args, { cwd, env, shell: win, detached: !win }), tag = d => String(d).split(/\r?\n/).filter(Boolean).forEach(l => console.log(`[${name}] ${l}`));
  p.stdout.on("data", tag); p.stderr.on("data", tag); p.on("exit", c => console.log(`[${name}] stopped (${c})`)); return p; });
console.log(`Agents http://localhost:${ports.agents}/health   API http://localhost:${ports.server}/api/health   App http://localhost:${ports.client}`);

// Says once what the agents service found about the Gemini key, and when the process answering started.
const token = () => { try { return process.env.AGENTS_TOKEN || /^\s*AGENTS_TOKEN\s*=\s*["']?([^"'#\r\n]*)/m.exec(readFileSync(join(root, ".env"), "utf8"))?.[1].trim() || ""; } catch { return ""; } };
(async () => {
  const headers = token() ? { "x-agents-token": token() } : {};
  for (let i = 0; i < 120 && kids[0].exitCode === null; i++) {
    await new Promise(r => setTimeout(r, 500));
    const h = await fetch(`http://127.0.0.1:${ports.agents}/health`, { headers, signal: AbortSignal.timeout(1000) }).then(r => r.json()).catch(() => null);
    if (h?.ok) return console.log(h.gemini ? `[agents] Gemini key: ${h.gemini}. Service started at ${h.startedAt}.` : "[agents] Up, but it did not report the Gemini key state.");
  }
  console.log("[agents] No answer from /health, so the Gemini key state is not known.");
})();

const signal = (p, how) => { try { if (win) spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"]); else process.kill(-p.pid, how); return true; } catch { return false; } };
let stopping = false;
async function stop() {
  if (stopping) return; stopping = true;
  kids.forEach(k => signal(k, "SIGTERM"));
  for (let waited = 0; waited < 5000 && !win && kids.some(k => signal(k, 0)); waited += 100) await new Promise(r => setTimeout(r, 100));
  if (!win) kids.forEach(k => signal(k, "SIGKILL"));
  process.exit(0);
}
["SIGINT", "SIGTERM", "SIGHUP"].forEach(s => process.on(s, stop));
