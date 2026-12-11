// Starts the agents service, the API server and the client together, and prints where each one is.
// Usage (from the project root):  node scripts/dev.mjs
// First time: pip install -r agents/requirements.txt, then npm install in server/ and client/.
import { spawn } from "node:child_process"; import { existsSync } from "node:fs"; import { join } from "node:path"; import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url)), win = process.platform === "win32";
if (!existsSync(join(root, ".env"))) { console.error("No .env file. Copy .env.example to .env and set GEMINI_API_KEY first."); process.exit(1); }
const venv = ["agents/.venv", ".venv"].map(d => join(root, d)).find(existsSync);
const py = venv ? join(venv, win ? "Scripts/python.exe" : "bin/python") : win ? "python" : "python3";
const jobs = [
  ["agents", py, ["-m", "uvicorn", "service:app", "--host", "127.0.0.1", "--port", "8001"], join(root, "agents")],
  ["server", win ? "npm.cmd" : "npm", ["run", "dev"], join(root, "server")],
  ["client", win ? "npm.cmd" : "npm", ["run", "dev"], join(root, "client")],
];
const kids = jobs.map(([name, cmd, args, cwd]) => { const p = spawn(cmd, args, { cwd, shell: win }), tag = d => String(d).split(/\r?\n/).filter(Boolean).forEach(l => console.log(`[${name}] ${l}`));
  p.stdout.on("data", tag); p.stderr.on("data", tag); p.on("exit", c => console.log(`[${name}] stopped (${c})`)); return p; });
console.log("Agents http://localhost:8001/health   API http://localhost:4000/api/health   App http://localhost:5173");
const stop = () => { kids.forEach(k => k.kill()); process.exit(0); }; process.on("SIGINT", stop); process.on("SIGTERM", stop);
