// Checks study rooms against a running API: presence, a message, the shared timer, leaving, the message limit and the limit on connections.
// It makes two throw-away accounts (qa-...@example.com) and removes them with the app's own account deletion.
//   BASE=http://localhost:4000 node scripts/rooms_check.mjs
import { createRequire } from "node:module"; import { randomBytes } from "node:crypto";
const { io } = createRequire(new URL("../server/package.json", import.meta.url))("socket.io-client");
let room; const BASE = (process.env.BASE || "http://localhost:4000").replace(/\/$/, ""), password = randomBytes(12).toString("base64url") + "aA1!";
const sockets = [], failed = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed.push(what); };
const api = async (method, path, body, cookie) => fetch(BASE + "/api" + path, { method, headers: { "content-type": "application/json", "x-requested-with": "focusflow", ...(cookie && { cookie }) }, body: body && JSON.stringify(body) });
async function account(name) {
  const r = await api("POST", "/auth/register", { email: `qa-${randomBytes(6).toString("hex")}@example.com`, password, name, accept: true });
  if (!r.ok) throw new Error(`could not register: ${r.status} ${await r.text()}`);
  return r.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
}
const next = (s, event, when = () => true, ms = 4000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => { s.off(event, f); reject(new Error(`no ${event}`)); }, ms);
  const f = v => { if (when(v)) { clearTimeout(timer); s.off(event, f); resolve(v); } }; s.on(event, f); });
const open = async cookie => { const s = io(BASE, { extraHeaders: { cookie, origin: BASE }, transports: ["websocket"], forceNew: true }); sockets.push(s); await next(s, "connect"); return s; };

const cookies = [], tickets = []; // one ticket per account, valid for a minute and usable by each of that account's connections
const ticketFor = async (cookie, code) => (await (await api("POST", code ? "/rooms/join" : "/rooms", { code }, cookie)).json());
try {
  cookies.push(await account("Room check one"), await account("Room check two"));
  const stranger = io(BASE, { transports: ["websocket"], forceNew: true, reconnection: false }); sockets.push(stranger);
  check((await next(stranger, "connect_error")).message === "auth", "a connection without a sign-in is refused");
  const made = await ticketFor(cookies[0]); room = made.code; tickets.push(made.ticket, (await ticketFor(cookies[1], room)).ticket);
  const a = await open(cookies[0]), b = await open(cookies[1]);
  a.emit("room:join", tickets[0]); await next(a, "room:state");
  let both = next(a, "room:state", s => s.members.length === 2); b.emit("room:join", tickets[1]);
  check((await both).members.map(m => m.name).join() === "Room check one,Room check two", "both are present, listed by name");
  let got = next(b, "room:message"); a.emit("room:message", room, "Ready?");
  check((await got).text === "Ready?", "a message reaches the other member");
  got = next(b, "room:state", s => s.timer > 0); a.emit("room:timer", room, 25); const t = (await got).timer;
  check(t > 1490 && t <= 1500, "the shared timer reaches the other member");
  got = next(b, "room:state", s => s.timer === 0); a.emit("room:timer", room, 0); await got; check(true, "stopping the timer reaches the other member");
  const limited = next(b, "room:limit"); let passed = 0; const count = () => passed++; a.on("room:message", count);
  for (let i = 0; i < 20; i++) b.emit("room:message", room, "again " + i);
  await limited; await new Promise(r => setTimeout(r, 600)); a.off("room:message", count);
  check(passed === 8, `the message limit lets 8 of 20 through (let ${passed})`);
  // Five connections for each account by default (SOCKETS_PER_ACCOUNT): one is open, four more fit and the next does not. The cap of 40 people is covered by server/tests/http.test.mjs.
  for (let i = 0; i < 4; i++) { const s = await open(cookies[0]); const joined = next(s, "room:state"); s.emit("room:join", tickets[0]); await joined; }
  const late = io(BASE, { extraHeaders: { cookie: cookies[0], origin: BASE }, transports: ["websocket"], forceNew: true, reconnection: false }); sockets.push(late);
  check(/Too many connections/.test((await next(late, "connect_error")).message), "a sixth connection for one account is refused");
  got = next(a, "room:state", s => !s.members.some(m => m.name === "Room check two")); b.disconnect();
  check((await got).members.length === 5, "leaving is seen by the others");
} catch (e) { check(false, e.message); }
finally {
  sockets.forEach(s => s.disconnect());
  for (const c of cookies) { const r = await api("DELETE", "/me", { password }, c); check(r.ok, "a throw-away account is removed"); }
}
process.exit(failed.length ? 1 : 0);
