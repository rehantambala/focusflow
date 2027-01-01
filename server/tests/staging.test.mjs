// What the staging host relies on (render.yaml): the settings in the blueprint, the visitor's address behind proxies, and no open door for other sites.
// The Secure cookie, hidden causes of failures and refused start-ups are in http.test.mjs and startup.test.mjs.
process.env.FOCUSFLOW_TEST = "1"; process.env.NODE_ENV = "production"; process.env.JWT_SECRET = "test-secret-".repeat(4); process.env.AGENTS_TOKEN = "t".repeat(32);
process.env.TRUST_PROXY = "1"; process.env.CORS_ORIGIN = "*"; process.env.RATE_LIMIT_STORE = ""; process.env.S3_BUCKET = ""; process.env.PWNED_CHECK = "";
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { readFileSync, readdirSync } from "node:fs"; import mongoose from "mongoose";
import { productionProblems } from "../core/security.js";
const { app, server, io } = await import("../index.js");
Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
let base; before(async () => { await new Promise(r => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(async () => { io.close(); await new Promise(r => server.close(r)); });

// Each service of the blueprint, and each of its variables with the lines that belong to it.
const services = readFileSync(new URL("../../render.yaml", import.meta.url), "utf8").replace(/\s+#.*$/gm, "").split(/^ {2}- type: /m).slice(1);
const variables = s => new Map(s.split(/^ {6}- key: /m).slice(1).map(v => { const [name, ...rest] = v.trimEnd().split("\n"); return [name.trim(), rest.map(x => x.trim()).join(" ")]; }));
const [api, agents] = services;

test("the blueprint has one public service, one private service, and one instance of each", () => {
  assert.deepEqual(services.map(s => s.split("\n")[0]), ["web", "pserv"]);
  for (const s of services) { assert.match(s, /^ {4}numInstances: 1$/m); assert.doesNotMatch(s, /scaling:/); }
  assert.match(api, /^ {4}healthCheckPath: \/api\/health$/m);
});
test("the blueprint sets everything production start-up asks for, and holds no secret", () => {
  const set = variables(api), needed = productionProblems({}).map(line => line.split(" ")[0]);
  assert.ok(needed.length >= 6); for (const name of needed) assert.ok(set.has(name), name);
  for (const [name, how] of [...set, ...variables(agents)]) if (/SECRET|TOKEN|KEY|SALT|MONGO_URL/.test(name)) assert.equal(how, "sync: false", name);
  assert.equal(variables(agents).get("AGENTS_TOKEN"), "sync: false"); assert.equal(variables(agents).get("NODE_ENV"), "value: production");
});

// A refused registration is counted by address and by nothing else, so its RateLimit header shows which address the API saw.
const left = async forwarded => { const r = await fetch(base + "/api/auth/register", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": forwarded }, body: JSON.stringify({ email: "qa@example.com", password: "x" }) });
  assert.equal(r.status, 400); return +/remaining=(\d+)/.exec(r.headers.get("ratelimit"))[1]; };
for (const hops of [1, 2]) test(`behind ${hops} trusted ${hops === 1 ? "proxy" : "proxies"}, a visitor is counted by the address the outermost one saw, whatever else the header claims`, async () => {
  app.set("trust proxy", hops); const seen = (visitor, forged) => [forged, visitor, ...(hops === 2 ? ["10.0.0.9"] : [])].filter(Boolean).join(", "), at = `203.0.113.${hops}`;
  const first = await left(seen(at)); assert.equal(await left(seen(at, "198.51.100.1")), first - 1); assert.equal(await left(seen(at, "198.51.100.2")), first - 2, "a made-up address earns nothing");
  assert.equal(await left(seen(`203.0.113.${hops + 10}`)), first, "another visitor has a full allowance");
});
test("no answer opens the API to every site, even with CORS_ORIGIN set to *", async () => {
  for (const method of ["GET", "OPTIONS"]) { const r = await fetch(base + "/api/health", { method, headers: { origin: "https://evil.example", "access-control-request-method": "POST" } });
    assert.equal(r.status, 403); assert.equal(r.headers.get("access-control-allow-origin"), null); }
  const page = await fetch(base + "/", { headers: { origin: "https://evil.example" } }); assert.equal(page.headers.get("access-control-allow-origin"), null);
});

test("every variable the code reads is named in render.yaml or docs/DEPLOY.md", () => {
  const root = new URL("../../", import.meta.url), text = f => readFileSync(new URL(f, root), "utf8"), known = text("render.yaml") + text("docs/DEPLOY.md");
  const files = ["server", "server/core", "server/study", "server/intake", "agents"].flatMap(d => readdirSync(new URL(d + "/", root)).filter(f => /\.(js|py)$/.test(f)).map(f => `${d}/${f}`));
  const read = new Set(files.flatMap(f => { const s = text(f); return [
    ...s.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)|(?:getenv|environ\.get|environ\.setdefault|\bnumber|_number|_float)\(\s*"([A-Z][A-Z0-9_]+)"|environ\["([A-Z][A-Z0-9_]+)"\]/g)].map(m => m[1] || m[2] || m[3])
    .concat([...s.matchAll(/\{([^{}]*)\}\s*=\s*process\.env/g)].flatMap(m => m[1].match(/\b[A-Z][A-Z0-9_]+\b/g) || [])); }));
  assert.ok(read.size > 60, `only ${read.size} variables were found`); for (const v of ["MONGO_URL", "OCR_MIN", "EXTRACT_SECONDS", "GEMINI_API_KEY"]) assert.ok(read.has(v), v);
  assert.deepEqual([...read].filter(v => !new RegExp(`\\b${v}\\b`).test(known)), []);
});
