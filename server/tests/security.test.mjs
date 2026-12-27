import test from "node:test"; import assert from "node:assert/strict";
import { str, oid, whole, normEmail, validEmail, passwordProblem, MAX_PASSWORD_BYTES, pwnedCount, isPwned, sameSecret, youtubeUrl, plain, contentSecurityPolicy, productionProblems } from "../core/security.js";
import crypto from "node:crypto";

test("str accepts only strings, so an object cannot reach a query", () => {
  assert.equal(str("abc", 10), "abc"); assert.equal(str("abcdef", 3), "abc");
  for (const v of [{ $ne: null }, ["a"], 5, null, undefined, true]) assert.equal(str(v, 10), "");
});

test("oid accepts a 24-character hex id and nothing else", () => {
  assert.ok(oid("507f1f77bcf86cd799439011")); assert.ok(oid("507F1F77BCF86CD799439011"));
// A number too large to keep exactly is one of the hostile inputs on purpose.
// eslint-disable-next-line no-loss-of-precision
  for (const v of ["", "123", "507f1f77bcf86cd79943901", "507f1f77bcf86cd7994390111", "zzzzzzzzzzzzzzzzzzzzzzzz", 123456789012345678901234, { $ne: 1 }, ["507f1f77bcf86cd799439011"], null, undefined])
    assert.equal(oid(v), false, String(JSON.stringify(v)));
});

test("whole clamps, floors and falls back", () => {
  assert.equal(whole(5.9, 0, 199, 0), 5); assert.equal(whole(-4, 0, 199, 0), 0); assert.equal(whole(9999, 0, 199, 0), 199); assert.equal(whole("12", 0, 199, 0), 12);
  for (const v of [{}, [], null, undefined, "x", NaN, Infinity]) assert.equal(whole(v, 0, 199, 7), 7);
});

test("emails are one spelling per address", () => {
  assert.equal(normEmail("  Asha@Example.COM "), "asha@example.com"); assert.equal(normEmail({ $ne: null }), ""); assert.equal(normEmail(null), "");
  assert.ok(validEmail("asha@example.com")); assert.ok(validEmail("a.b+c@sub.example.co.in"));
  for (const v of ["", "a", "a@b", "a@@b.com", "a b@c.com", "@x.com", "a@.com", "a@b..com", "a".repeat(65) + "@x.com", "a@" + "b".repeat(250) + ".com", {}, null]) assert.equal(validEmail(v), false, String(v));
});

test("password policy", () => {
  assert.equal(passwordProblem("river-lantern-47", "asha@example.com"), "");
  assert.match(passwordProblem("short1", ""), /at least eight/);
  assert.match(passwordProblem("x".repeat(MAX_PASSWORD_BYTES + 1), ""), /72 bytes/);
  assert.equal(passwordProblem("x7".repeat(36), ""), "");                      // exactly 72 bytes is allowed
  assert.match(passwordProblem("é".repeat(37), ""), /72 bytes/);               // 74 bytes though only 37 characters
  for (const p of ["password", "Password123", "12345678", "qwertyuiop", "aaaaaaaa", "abcdefgh", "01234567"]) assert.match(passwordProblem(p, ""), /too common/, p);
  assert.match(passwordProblem("asha@example.com", "asha@example.com"), /email/);
  assert.match(passwordProblem("ashareddy", "ashareddy@example.com"), /email/);
  assert.match(passwordProblem({ a: 1 }, ""), /Enter a password/);
});

test("breach check reads the range reply and fails open", async () => {
  const sha = crypto.createHash("sha1").update("river-lantern-47").digest("hex").toUpperCase();
  assert.equal(pwnedCount(`ABCDEF:3\r\n${sha.slice(5)}:12\r\n`, sha.slice(5)), 12);
  assert.equal(pwnedCount(`${sha.slice(5)}:0\r\n`, sha.slice(5)), 0);                       // padding rows have a count of zero
  assert.equal(pwnedCount("", sha.slice(5)), 0);
  let asked; const hit = async url => { asked = url; return { ok: true, text: async () => `${sha.slice(5)}:9\r\nFFFFF:1` }; };
  assert.equal(await isPwned("river-lantern-47", hit), true);
  assert.equal(asked, `https://api.pwnedpasswords.com/range/${sha.slice(0, 5)}`);          // only five characters leave the server
  assert.equal(asked.includes(sha.slice(5)), false);
  assert.equal(await isPwned("river-lantern-47", async () => ({ ok: true, text: async () => "FFFFF:1" })), false);
  assert.equal(await isPwned("x", async () => { throw new Error("offline"); }), false);
  assert.equal(await isPwned("x", async () => ({ ok: false, text: async () => "" })), false);
});

test("sameSecret compares equal secrets only", () => {
  assert.equal(sameSecret("abc", "abc"), true); assert.equal(sameSecret("abc", "abd"), false); assert.equal(sameSecret("abc", "abcd"), false);
  for (const [a, b] of [["", ""], [null, "x"], ["x", undefined], [1, 1], [{}, {}]]) assert.equal(sameSecret(a, b), false);
});

test("youtubeUrl allows only https links to YouTube and returns the parsed address", () => {
  assert.equal(youtubeUrl("https://www.youtube.com/watch?v=abc123"), "https://www.youtube.com/watch?v=abc123");
  assert.equal(youtubeUrl("  https://youtu.be/abc123  "), "https://youtu.be/abc123");
  assert.equal(youtubeUrl("https://m.youtube.com:443/watch?v=a"), "https://m.youtube.com/watch?v=a");
  for (const v of ["http://www.youtube.com/watch?v=a", "https://evil.example/watch?v=a", "https://www.youtube.com.evil.example/", "https://youtube.com@evil.example/",
    "https://user:pw@www.youtube.com/", "https://www.youtube.com:8443/", "https://169.254.169.254/latest/meta-data", "https://localhost/", "ftp://youtu.be/a", "javascript:alert(1)",
    "//www.youtube.com/a", "www.youtube.com/watch?v=a", "https://" + "a".repeat(300) + ".youtube.com/", "", {}, null])
    assert.equal(youtubeUrl(v), null, String(v));
});

test("plain removes control characters and collapses spaces", () => {
  assert.equal(plain("  Hello\u0000\u0007 \n\t world  ", 50), "Hello world"); assert.equal(plain("abcdef", 3), "abc"); assert.equal(plain({}, 5), "");
  assert.equal(plain("notes\u202Efdp.exe\u2066\u200E\u200B\uFEFF\u0085 x", 50), "notes fdp.exe x"); // marks that turn text round or hide it: a name must read as it is
  assert.equal(plain("क्\u200Dष న్\u200Cమ", 50), "क्\u200Dष న్\u200Cమ");                 // the joiners that Hindi and Telugu are written with stay
  assert.equal(plain("x<5 and y>3", 50), "x<5 and y>3");                               // maths is left alone
});

test("content security policy", () => {
  const off = contentSecurityPolicy(), on = contentSecurityPolicy({ google: true });
  assert.deepEqual(off.scriptSrc, ["'self'"]); assert.deepEqual(off.frameSrc, ["'none'"]); assert.deepEqual(off.frameAncestors, ["'none'"]); assert.deepEqual(off.objectSrc, ["'none'"]);
  assert.ok(on.scriptSrc.includes("https://accounts.google.com/gsi/client")); assert.ok(!off.scriptSrc.some(x => x.includes("google")));
  for (const p of [off, on]) assert.ok(!p.scriptSrc.includes("'unsafe-inline'") && !p.scriptSrc.includes("'unsafe-eval'") && !p.scriptSrc.includes("*"));
});

test("production refuses to start unless the rate limit store, agents token, JWT secret, allowance salt and a credentialed Mongo address are all set", () => {
  const good = { TRUST_PROXY: "1", RATE_LIMIT_STORE: "mongo", AGENTS_TOKEN: "a".repeat(32), JWT_SECRET: "b".repeat(48), ALLOWANCE_SALT: "c".repeat(32), MONGO_URL: "mongodb://app:s3cret%40x@db.internal:27017/focusflow?authSource=admin" };
  assert.deepEqual(productionProblems(good), []);
  assert.deepEqual(productionProblems({ ...good, MONGO_URL: "mongodb+srv://app:pw@cluster0.example.net/focusflow" }), []);
  for (const [name, env] of Object.entries({ "memory limits": { ...good, RATE_LIMIT_STORE: undefined }, "other store": { ...good, RATE_LIMIT_STORE: "memory" }, "no agents token": { ...good, AGENTS_TOKEN: "" }, "no secret": { ...good, JWT_SECRET: undefined }, "no salt": { ...good, ALLOWANCE_SALT: undefined }, "short salt": { ...good, ALLOWANCE_SALT: "short" },
    "no Mongo address": { ...good, MONGO_URL: undefined }, "no credentials": { ...good, MONGO_URL: "mongodb://127.0.0.1:27017/focusflow" }, "user only": { ...good, MONGO_URL: "mongodb://app@db/focusflow" }, "empty password": { ...good, MONGO_URL: "mongodb://app:@db/focusflow" }, "wrong scheme": { ...good, MONGO_URL: "http://app:pw@db/focusflow" } }))
    assert.equal(productionProblems(env).length, 1, name);
  for (const v of [undefined, "", "0", "-1", "1.5", "two", "true", "loopback", " 1", "01x"]) { const bad = productionProblems({ ...good, TRUST_PROXY: v }); assert.equal(bad.length, 1, String(v)); assert.match(bad[0], /^TRUST_PROXY/); }
  for (const v of ["1", "2", "10"]) assert.deepEqual(productionProblems({ ...good, TRUST_PROXY: v }), [], v);
  assert.equal(productionProblems({}).length, 6, "everything missing is reported");
  assert.ok(!productionProblems({ MONGO_URL: "mongodb://app:topsecret@db/x" }).join(" ").includes("topsecret"), "no value is repeated in the message");
});
