// The browser's storage, fetch and location are replaced by stand-ins, so this runs under plain Node: node --test tests/api.test.js
import test from "node:test"; import assert from "node:assert/strict";

const store = new Map(), calls = []; let reply, reloads = 0;
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.location = { hash: "#/x", reload: () => { reloads++; } };
globalThis.fetch = async (url, init) => { calls.push({ url, init }); const r = reply(url, init); return { ok: r.status < 400, status: r.status, headers: { get: k => r.headers?.[k.toLowerCase()] ?? null }, json: async () => { if (r.body === undefined) throw new Error("no body"); return r.body; } }; };
store.set("ff.token", "left-over-from-an-older-version");
const { api, session } = await import("../src/lib/api.js");
const reset = () => { store.clear(); calls.length = 0; reloads = 0; location.hash = "#/x"; };

test("an older stored token is removed, and no sign-in secret is ever kept by the page", async () => {
  assert.equal(store.has("ff.token"), false);
  reset(); session.set({ email: "a@b.c", name: "A" }); assert.deepEqual([...store.keys()], ["ff.user"]); assert.equal("token" in session, false);
});

test("every request carries the guard header and the cookie, and never a bearer token", async () => {
  reset(); session.set({ email: "a@b.c" }); reply = () => ({ status: 200, body: { ok: 1 } });
  await api("/decks", { method: "POST", json: { a: 1 } }); const h = calls[0].init.headers;
  assert.equal(h["x-requested-with"], "focusflow"); assert.equal(h.authorization, undefined); assert.equal(calls[0].init.credentials, "same-origin"); assert.equal(h["content-type"], "application/json"); assert.equal(calls[0].init.body, '{"a":1}');
});

test("a refused sign-in ends the session and returns to the start", async () => {
  reset(); session.set({ email: "a@b.c" }); reply = () => ({ status: 401, body: { error: "Sign in to continue." } });
  await assert.rejects(api("/decks"), /sign-in has ended/);
  assert.equal(session.user(), null); assert.equal(reloads, 1); assert.equal(location.hash, "");
});

test("a 401 that arrives after the person has already signed out does not reload the page again", async () => {
  reset(); session.set({ email: "a@b.c" }); reply = () => { session.clear(); return { status: 401, body: { error: "Sign in to continue." } }; };
  await assert.rejects(api("/decks"), /Sign in to continue/); assert.equal(reloads, 0);
});

test("a wrong password is shown as an error and does not reload the page", async () => {
  reset(); reply = () => ({ status: 401, body: { error: "The email address or password is incorrect." } });
  await assert.rejects(api("/auth/login", { method: "POST", json: { email: "a@b.c", password: "x" } }), /email address or password is incorrect/);
  assert.equal(reloads, 0);
  session.set({ email: "a@b.c" }); await assert.rejects(api("/auth/login", { method: "POST", json: {} }), /incorrect/); assert.equal(reloads, 0); assert.ok(session.user());
});

test("other errors keep the session, and carry the status and code for the screen to use", async () => {
  reset(); session.set({ email: "a@b.c" }); reply = () => ({ status: 429, body: { error: "Too many requests." } });
  await assert.rejects(api("/decks"), e => /Too many requests/.test(e.message) && e.status === 429); assert.ok(session.user()); assert.equal(reloads, 0);
  reply = () => ({ status: 403, body: { error: "That password is not correct.", code: "password" } }); await assert.rejects(api("/me", { method: "DELETE", json: {} }), e => e.status === 403 && e.code === "password");
  reply = () => ({ status: 409, body: { error: "That submission is already being saved." } }); await assert.rejects(api("/results", { method: "POST", json: {} }), e => e.status === 409);
  reply = () => ({ status: 500 }); await assert.rejects(api("/decks"), /status 500/);
});

test("ending a session clears it at once and tells the server", async () => {
  reset(); session.set({ email: "a@b.c" }); reply = () => ({ status: 200, body: { ok: true } });
  session.end(); assert.equal(session.user(), null);
  assert.equal(calls.length, 1); assert.equal(calls[0].url, "/api/auth/logout"); assert.equal(calls[0].init.method, "POST"); assert.equal(calls[0].init.headers["x-requested-with"], "focusflow"); assert.equal(calls[0].init.keepalive, true);
  calls.length = 0; session.end(); assert.equal(calls.length, 0, "nothing to tell the server when no one is signed in");
});

test("a failed logout call does not matter", async () => {
  reset(); session.set({ email: "a@b.c" }); reply = () => { throw new Error("offline"); }; session.end(); await new Promise(r => setTimeout(r, 10)); assert.equal(session.user(), null);
});
