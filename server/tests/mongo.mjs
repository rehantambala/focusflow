// A temporary MongoDB and the real routes, for the tests that need both. Settings must be in process.env before start() is called.
import { spawn, spawnSync } from "node:child_process"; import { createServer } from "node:net"; import { mkdtemp, rm } from "node:fs/promises"; import { tmpdir } from "node:os"; import { join } from "node:path";
export const skip = spawnSync("mongod", ["--version"]).status === 0 ? false : "mongod is not installed";
// A port that is free now, given by the system: files run side by side, and two of them must never ask for the same one.
const freePort = () => new Promise((yes, no) => { const s = createServer().once("error", no).listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => yes(port)); }); });
export async function start(name, _port, settings = {}) {
  const port = await freePort();
  const dir = await mkdtemp(join(tmpdir(), `ff-${name}-`)), mongod = spawn("mongod", ["--dbpath", dir, "--port", String(port), "--bind_ip", "127.0.0.1", "--quiet"], { stdio: "ignore" });
  Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4), UPLOAD_DIR: join(dir, "up"), S3_BUCKET: "", AGENTS_URL: "http://127.0.0.1:9", ...settings });
  const app = await import("../index.js"), mongoose = (await import("mongoose")).default;
  await mongoose.connect(`mongodb://127.0.0.1:${port}/${name}`, { serverSelectionTimeoutMS: 20000 }); await Promise.all(Object.values(mongoose.models).map(m => m.init().catch(() => {}))); await app.Result.createIndexes();
  await new Promise(r => app.server.listen(0, "127.0.0.1", r)); const base = `http://127.0.0.1:${app.server.address().port}/api`; let n = 0;
  const ahead = new Date().getUTCHours() - 12, NOON = `Etc/GMT${ahead < 0 ? "" : "+"}${ahead}`; // where it is now about noon, so that the stop time never interferes
  const person = async (more = {}) => { const u = await app.User.create({ email: `${name}${++n}@example.com`, exam: "Other", timezone: NOON, ...more }); return { u, id: u.id, token: app.issue({ cookie() {} }, u).token }; };
  const call = async (who, method, path, body) => { const r = await fetch(base + path, { method, headers: { ...(who && { authorization: "Bearer " + who.token }), ...(body && { "content-type": "application/json" }) }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json().catch(() => null) }; };
  const stop = async () => { app.io.close(); app.server.closeAllConnections(); await new Promise(r => app.server.close(r)); await mongoose.disconnect(); await new Promise(r => { mongod.once("exit", r); mongod.kill("SIGTERM"); }); await rm(dir, { recursive: true, force: true }); };
  return { app, mongoose, base, dir, person, call, stop };
}
