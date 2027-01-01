// Google sign-in, with the real token verification and a stand-in for Google's signing certificates: tokens are signed here with a local key.
// So the audience, expiry, issuer and signature checks are the library's own. Nothing is sent to Google.
import crypto from "node:crypto"; import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import jwt from "jsonwebtoken";
const CLIENT = "test-client.apps.googleusercontent.com";
Object.assign(process.env, { FOCUSFLOW_TEST: "1", JWT_SECRET: "test-secret-".repeat(4), GOOGLE_CLIENT_ID: CLIENT });
const { OAuth2Client } = await import("google-auth-library"); const mongoose = (await import("mongoose")).default;
const pair = () => crypto.generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const google = pair(), stranger = pair();
OAuth2Client.prototype.getFederatedSignonCertsAsync = async () => ({ certs: { k1: google.publicKey }, format: "PEM" });
const { server, io, User } = await import("../index.js");
Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
const created = []; User.findOne = async () => null; User.create = async d => { const u = { id: "0123456789abcdef01234567", tokenVersion: 0, ...d, save: async () => {} }; created.push(u); return u; };
let base;
before(async () => { await new Promise(r => server.listen(0, "127.0.0.1", r)); base = `http://127.0.0.1:${server.address().port}`; });
after(async () => { io.close(); await new Promise(r => server.close(r)); });

const now = () => Math.floor(Date.now() / 1000);
const token = (claims = {}, key = google.privateKey) => jwt.sign({ iss: "https://accounts.google.com", aud: CLIENT, sub: "1", email: "qa-learner@example.com", email_verified: true, iat: now(), exp: now() + 600, ...claims }, key, { algorithm: "RS256", keyid: "k1", noTimestamp: false });
const signIn = credential => fetch(base + "/api/auth/google", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ credential, accept: true }) });

test("a token signed for this app signs the person in", async () => {
  const r = await signIn(token()); assert.equal(r.status, 200); assert.match(r.headers.get("set-cookie"), /ff_session=/); assert.equal(created.length, 1);
});

for (const [name, credential] of [
  ["issued to another app (wrong audience)", () => token({ aud: "someone-else.apps.googleusercontent.com" })],
  ["expired", () => token({ iat: now() - 7200, exp: now() - 3600 })],
  ["from another issuer", () => token({ iss: "https://evil.example" })],
  ["signed with another key", () => token({}, stranger.privateKey)],
  ["not a token", () => "not-a-token"],
]) test(`a token ${name} is refused`, async () => {
  const before = created.length, r = await signIn(credential()); assert.equal(r.status, 401); assert.equal(r.headers.get("set-cookie"), null); assert.equal(created.length, before);
  assert.deepEqual(await r.json(), { error: "Google sign-in could not be verified." });
});
