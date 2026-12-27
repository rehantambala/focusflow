// What the server accepts, and the headers it sends. Everything here is a pure function, so it is tested without a database (tests/security.test.mjs).
import crypto from "node:crypto";

// ---- Types: a request body is untrusted, so a value is used only after its type is checked. An object where a string is expected
// (for example {"$ne": null} as an email address) must never reach a database query.
export const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
export const oid = v => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
export const whole = (v, lo, hi, fallback = lo) => { const n = typeof v === "number" || typeof v === "string" ? Math.floor(+v) : NaN; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback; };

// ---- Dates: YYYY-MM-DD and a real calendar day, nothing else. Rejects "2027", "+010000-01-01", "Jan 5 2027 10:00 PST" and "2027-02-30".
export function isoDate(v) {
  if (typeof v !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)) return null;
  const d = new Date(v + "T00:00:00Z"); return !isNaN(d) && d.toISOString().slice(0, 10) === v ? d : null;
}

// ---- Credentials in a request. The Authorization header must be exactly "Bearer <token>"; a cookie is read by name.
export const bearer = h => { const m = /^Bearer ([A-Za-z0-9._-]{10,2000})$/i.exec(typeof h === "string" ? h : ""); return m ? m[1] : ""; };
export function cookie(header, name) {
  if (typeof header !== "string" || header.length > 8000) return "";
  for (const part of header.split(";")) { const i = part.indexOf("="); if (i > 0 && part.slice(0, i).trim() === name) { const v = part.slice(i + 1).trim(); return /^[A-Za-z0-9._-]{10,2000}$/.test(v) ? v : ""; } }
  return "";
}
// A request that changes something and arrives with a cookie must also carry this header. A page on another site cannot add it without the
// browser first asking this server for permission (which the server does not give), so a cookie alone is never enough to act on someone's account.
export const CSRF_HEADER = "x-requested-with", CSRF_VALUE = "focusflow";
// A duplicate-key error from MongoDB, in the shapes the driver gives it (a single write, or a bulk insert).
export const dup = e => e?.code === 11000 || (Array.isArray(e?.writeErrors) ? e.writeErrors : []).some(w => (w?.code ?? w?.err?.code) === 11000);
export const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// ---- Email: one spelling per address, so A@x.com and a@x.com are one account.
export const normEmail = v => (typeof v === "string" ? v.trim().toLowerCase() : "");
export const validEmail = e => typeof e === "string" && e.length <= 254 && /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/.test(e);

// ---- Passwords. bcrypt reads only the first 72 bytes, so a longer password is refused rather than silently shortened.
export const MAX_PASSWORD_BYTES = 72;
const COMMON = new Set(("password password1 password12 password123 password1234 password@123 passw0rd p@ssw0rd 12345678 123456789 1234567890 11111111 00000000 12341234 "
  + "123123123 87654321 qwertyui qwertyuiop qwerty123 qwerty1234 1q2w3e4r 1qaz2wsx asdfghjk asdfghjkl zxcvbnm1 iloveyou iloveyou1 abc12345 abcd1234 abcdefgh "
  + "welcome1 welcome123 welcome@123 admin123 admin@123 administrator letmein1 letmein123 football baseball superman trustno1 dragon12 monkey123 sunshine1 "
  + "princess1 master123 shadow123 michael1 charlie1 india123 india@123 student123 college123 changeme changeme1 default1 test1234 testtest guest123").split(" "));
export function passwordProblem(password, email = "") {
  if (typeof password !== "string") return "Enter a password.";
  if (password.length < 8) return "Use a password of at least eight characters.";
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) return "Use a password of at most 72 bytes (about 72 letters and numbers). Longer passwords are cut short by the hashing method.";
  const p = password.toLowerCase(), local = String(email).split("@")[0];
  if (COMMON.has(p) || /^(.)\1+$/.test(p) || "0123456789".includes(p) || "abcdefghijklmnopqrstuvwxyz".includes(p)) return "That password is too common. Choose one that is not on lists of the most-used passwords.";
  if (p === String(email).toLowerCase() || (local.length >= 4 && p === local)) return "The password must not be your email address.";
  return "";
}
// Optional breach check against Haveibeenpwned's range API. Only the first five characters of the SHA-1 hash leave the server (k-anonymity).
// It fails open: if the service is slow or unreachable, the password is accepted.
export const pwnedCount = (body, suffix) => { for (const line of String(body).split(/\r?\n/)) { const [s, n] = line.trim().split(":"); if (s && s.toUpperCase() === suffix) return Math.max(0, parseInt(n, 10) || 0); } return 0; };
export async function isPwned(password, fetchImpl = fetch) {
  const h = crypto.createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  try { const r = await fetchImpl(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`, { headers: { "Add-Padding": "true" }, signal: AbortSignal.timeout(2000) });
    return r.ok && pwnedCount(await r.text(), h.slice(5)) > 0; } catch { return false; }
}

// ---- Secrets: compare in constant time.
export const sameSecret = (a, b) => typeof a === "string" && typeof b === "string" && a.length > 0 && b.length > 0
  && crypto.timingSafeEqual(crypto.createHash("sha256").update(a).digest(), crypto.createHash("sha256").update(b).digest());

// ---- YouTube links: https only, no credentials, no odd port, and the parsed address (not the raw string) is what gets fetched.
const YOUTUBE = new Set(["www.youtube.com", "youtube.com", "m.youtube.com", "youtu.be"]);
export function youtubeUrl(v, max = 300) {
  if (typeof v !== "string" || v.length > max) return null;
  let u; try { u = new URL(v.trim()); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443") || !YOUTUBE.has(u.hostname)) return null;
  return u.href;
}

// ---- Rooms and model-written text never reach a page as HTML; this keeps names short and free of control characters and of the
// marks that reverse or hide text (a file shown as "notes exe.pdf" must not be "notes fdp.exe"). The joiners U+200C and U+200D stay: Hindi and Telugu need them.
export const plain = (v, max) => str(v, max * 2).replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// ---- Names given by a learner (a topic, a chapter) as keys. In a plain object "__proto__" is the prototype every object shares, so such a table is a Map or one of these, which have none.
export const table = (entries = []) => { const o = Object.create(null); for (const [k, v] of entries) o[k] = v; return o; };
const RESERVED = new Set(["__proto__", "constructor", "prototype"]);
export const reserved = name => RESERVED.has(name); // refused as a topic as well, as a second barrier

// ---- Headers. The built client is served by this server in production, so the policy lives here.
// Scripts only from this origin (and Google's sign-in script when configured). Inline styles are allowed because React sets style attributes.
export function contentSecurityPolicy({ google = false } = {}) {
  const g = "https://accounts.google.com/gsi/";
  return {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", ...(google ? [g + "client"] : [])],
    styleSrc: ["'self'", "'unsafe-inline'", ...(google ? [g + "style"] : [])],
    imgSrc: ["'self'", "data:"],
    fontSrc: ["'self'"],
    connectSrc: ["'self'", ...(google ? [g] : [])],
    frameSrc: google ? [g] : ["'none'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
  };
}

// ---- Production start-up. A server that would run with a weaker setting than production needs is not started. Returns the names that are wrong; never a value.
const CREDENTIALED_MONGO = /^mongodb(?:\+srv)?:\/\/[^/:@\s]+:[^/@\s]+@/;
export function productionProblems(env) {
  const bad = [];
  if (env.RATE_LIMIT_STORE !== "mongo") bad.push("RATE_LIMIT_STORE must be mongo, so sign-in limits survive a restart and are shared by every process");
  if (!env.AGENTS_TOKEN) bad.push("AGENTS_TOKEN must be set");
  if (!env.JWT_SECRET) bad.push("JWT_SECRET must be set");
  if ((env.ALLOWANCE_SALT || "").length < 16) bad.push("ALLOWANCE_SALT must be set to a random string of at least 16 characters");
  if (!/^[1-9]\d*$/.test(env.TRUST_PROXY || "")) bad.push("TRUST_PROXY must be the number of proxies in front of the API, a whole number of 1 or more, so that per-address limits count real visitors");
  if (!CREDENTIALED_MONGO.test(env.MONGO_URL || "")) bad.push("MONGO_URL must be a mongodb:// or mongodb+srv:// address that carries a user name and password");
  return bad;
}
