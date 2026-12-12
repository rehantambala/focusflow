// Prints the state of every connection, using the API's health endpoint. Run after starting everything: node scripts/check.mjs
// The detail (database, agents, model) is shown only to a caller that holds AGENTS_TOKEN, which is read from the environment or from the .env file.
import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
const env = (() => { try { return readFileSync(fileURLToPath(new URL("../.env", import.meta.url)), "utf8"); } catch { return ""; } })();
const fromEnvFile = name => new RegExp(`^${name}=(.*)$`, "m").exec(env)?.[1]?.trim().replace(/^["']|["']$/g, "") || "";
const fromFile = fromEnvFile("AGENTS_TOKEN");
// Google sign-in needs both. Only whether each is set is printed, never its value.
console.log("Google sign-in variables: " + ["GOOGLE_CLIENT_ID", "VITE_GOOGLE_CLIENT_ID"].map(n => `${n} ${process.env[n] || fromEnvFile(n) ? "present" : "missing"}`).join(", "));
const token = process.env.AGENTS_TOKEN || fromFile || "";
const url = (process.env.API_URL || "http://localhost:4000") + "/api/health";
try {
  const h = await (await fetch(url, { headers: token ? { "x-agents-token": token } : {}, signal: AbortSignal.timeout(5000) })).json();
  const row = (n, ok, note = "") => console.log(`${ok ? "OK    " : "FAIL  "}${n}${note ? "  " + note : ""}`);
  if (!("agents" in h)) { console.log(`${h.ok ? "OK    " : "FAIL  "}API server answers${h.ok ? "" : ", but the database is not connected"}\nThe other checks need AGENTS_TOKEN: set it in .env, then run this again.`); process.exit(h.ok ? 0 : 1); }
  row("API server", h.server); row("MongoDB", h.database, h.database ? "" : "check MONGO_URL and that MongoDB is running");
  row("Agents service", h.agents, h.agents ? "" : "start it, then check AGENTS_URL and that AGENTS_TOKEN is the same in both");
  row("Gemini key loaded", !!h.model, h.model ? `model ${h.model}` : "GEMINI_API_KEY is missing in .env");
  console.log(`File storage: ${h.storage}`); process.exit(h.server && h.database && h.agents && h.model ? 0 : 1);
} catch { console.log("FAIL  API server is not reachable at " + url); process.exit(1); }
