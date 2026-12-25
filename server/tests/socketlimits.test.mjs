// Socket limits belong to the account and to the network address, not to one connection. The database is replaced by stand-ins.
process.env.FOCUSFLOW_TEST = "1"; process.env.JWT_SECRET = "test-secret-".repeat(4); for (const k of ["SOCKETS_PER_ACCOUNT", "SOCKETS_PER_ADDRESS", "ROOM_PROGRESS_PER_MINUTE", "SOCKET_MAX_BYTES"]) delete process.env[k]; process.env.TRUST_PROXY = "1";
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import mongoose from "mongoose"; import { io as connect } from "socket.io-client";
import { places, rate } from "../core/limits.js";

const app = await import("../index.js"), { server, io, User } = app; let base;
Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
const users = new Map(), q = v => ({ select() { return this; }, lean: async () => v, then: (a, b) => Promise.resolve(v).then(a, b) });
User.findById = id => q(users.get(String(id)) ?? null);
const person = (name = "Asha") => { const id = new mongoose.Types.ObjectId().toHexString(); users.set(id, { _id: id, id, name, tokenVersion: 0 }); return { id, token: app.issue({ cookie() {} }, { id, tokenVersion: 0 }).token }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const address = () => `10.0.${n >> 8}.${n++ & 255}`; // each test comes from an address of its own, as a proxy would report it
const open = (p, from) => new Promise((ok, no) => { const s = connect(base, { auth: { token: p.token }, extraHeaders: { "x-forwarded-for": from }, transports: ["websocket"], reconnection: false, forceNew: true });
  s.on("connect", () => ok(s)); s.on("connect_error", e => { s.close(); no(e); }); });
const post = async (p, path, json) => { const r = await fetch(base + path, { method: "POST", headers: { authorization: "Bearer " + p.token, "content-type": "application/json", "x-forwarded-for": address() }, body: JSON.stringify(json) }); return { s: r.status, d: await r.json() }; };
const enter = (s, ticket) => new Promise(r => { s.once("room:state", r); s.emit("room:join", ticket); });
before(async () => { await new Promise(r => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(async () => { io.close(); await new Promise(r => server.close(r)); });

test("an account may hold five connections; the sixth is refused with a plain error, and closing one makes room", async () => {
  const p = person(), from = address(), held = [];
  for (let i = 0; i < 5; i++) held.push(await open(p, from));
  await assert.rejects(open(p, from), /Too many connections are open for this account/);
  const other = await open(person(), from); assert.ok(other.connected, "another person on the same address is not affected"); other.close();
  held.pop().close(); await wait(50); held.push(await open(p, from)); held.forEach(s => s.close());
});

test("connections opened at the same moment cannot pass the limit together", async () => {
  const p = person(), from = address(), all = await Promise.allSettled(Array.from({ length: 12 }, () => open(p, from)));
  assert.equal(all.filter(x => x.status === "fulfilled").length, 5); all.forEach(x => x.value?.close());
});

test("one network address may hold twenty connections, and another address is served", async () => {
  const from = address(), held = []; for (let i = 0; i < 20; i++) held.push(await open(person(), from));
  await assert.rejects(open(person(), from), /Too many connections are open from this network/);
  const elsewhere = await open(person(), address()); assert.ok(elsewhere.connected); [...held, elsewhere].forEach(s => s.close());
});

test("progress from one account is passed on thirty times a minute, over all its connections", async () => {
  const p = person("Asha"), watcher = person("Ravi"), { d: room } = await post(p, "/api/rooms", {}), key = (await post(watcher, "/api/rooms/join", { code: room.code })).d.ticket;
  const a = await open(p, address()), b = await open(p, address()), w = await open(watcher, address()); await enter(a, room.ticket); await enter(b, room.ticket); await enter(w, key); await wait(50);
  let seen = 0; w.on("room:state", () => seen++);
  for (let i = 1; i <= 100; i++) (i % 2 ? a : b).emit("room:progress", room.code, { done: i, total: 200 });
  await wait(300); assert.equal(seen, 30);
  w.emit("room:progress", room.code, { done: 7, total: 9 }); await wait(100); assert.equal(seen, 31, "another member's progress still arrives");
  [a, b, w].forEach(s => s.close());
});

test("messages are counted by account, so a second connection earns no more", async () => {
  const p = person(), { d: room } = await post(p, "/api/rooms", {}), a = await open(p, address()), b = await open(p, address()); await enter(a, room.ticket); await enter(b, room.ticket);
  let heard = 0, told = 0; a.on("room:message", () => heard++); b.on("room:limit", () => told++);
  for (let i = 0; i < 8; i++) { a.emit("room:message", room.code, "a" + i); b.emit("room:message", room.code, "b" + i); }
  await wait(300); assert.equal(heard, 8); assert.ok(told > 0, "the sender is told"); a.close(); b.close();
});

test("an account holds two rooms at most, over all its connections, and counts once in a room", async () => {
  const p = person(), rooms = []; for (let i = 0; i < 3; i++) rooms.push((await post(p, "/api/rooms", {})).d);
  const a = await open(p, address()), b = await open(p, address()); await enter(a, rooms[0].ticket); await enter(b, rooms[1].ticket);
  let third = false; b.on("room:state", s => { if (s.room === rooms[2].code) third = true; }); b.emit("room:join", rooms[2].ticket); await wait(150); assert.equal(third, false);
  assert.equal((await enter(b, rooms[0].ticket)).members.length, 2, "a second tab in the same room is allowed"); a.close(); b.close();
});

test("an event larger than ten kilobytes ends the connection, and the server goes on", async () => {
  const p = person(), { d: room } = await post(p, "/api/rooms", {}), s = await open(p, address()); await enter(s, room.ticket);
  const gone = new Promise(r => s.on("disconnect", r)); s.emit("room:progress", room.code, { done: 1, total: 2, more: "x".repeat(20_000) });
  assert.ok(await Promise.race([gone, wait(1000)]), "still connected"); const again = await open(p, address()); assert.ok(again.connected); again.close();
});

test("a normal evening: three tabs, a room, progress after each answer and a few messages", async () => {
  const p = person("Asha"), from = address(), { d: room } = await post(p, "/api/rooms", {}), tabs = [await open(p, from), await open(p, from), await open(p, from)], state = [], said = []; await enter(tabs[0], room.ticket);
  tabs[0].on("room:state", s => state.push(s.members[0].done)); tabs[0].on("room:message", m => said.push(m.text));
  for (let i = 1; i <= 25; i++) tabs[0].emit("room:progress", room.code, { done: i, total: 25 });
  for (const m of ["Hello", "Ready", "Starting"]) tabs[0].emit("room:message", room.code, m);
  await wait(200); assert.equal(state.at(-1), 25); assert.deepEqual(said, ["Hello", "Ready", "Starting"]); tabs.forEach(s => s.close());
});

test("places are given back once, and a rate forgets what is older than its window", () => {
  const hall = places(1), give = hall.take("__proto__"); assert.ok(give); assert.equal(hall.take("__proto__"), null); give(); give(); const next = hall.take("__proto__"); assert.ok(next); assert.equal(hall.take("__proto__"), null); next(); assert.equal(hall.size, 0);
  const clock = { t: 0 }, r = rate(2, 1000, () => clock.t); assert.deepEqual([r.allow("a"), r.allow("a"), r.allow("a"), r.allow("b")], [true, true, false, true]);
  clock.t = 1000; assert.equal(r.allow("a"), true); clock.t = 5000; r.prune(); assert.equal(r.size, 0);
});
