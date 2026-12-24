// Run this against a real MongoDB before relying on the shared rate-limit store or the unique index on Result:
//   MONGODB_URI=mongodb://127.0.0.1:27017 node tests/probe_mongo.mjs
// It works in a scratch database named focusflow_probe_<random>, which it drops at the end. It never touches your real data.
// The automated tests use stand-ins for MongoDB; this script is the check against the real thing.
import mongoose from "mongoose"; import { MongoStore } from "../core/ratestore.js"; import { dup } from "../core/security.js";
const uri = process.env.MONGODB_URI || process.env.MONGO_URI; if (!uri) { console.error("Set MONGODB_URI first."); process.exit(2); }
const name = "focusflow_probe_" + Math.random().toString(36).slice(2, 10); let failed = 0;
const check = (ok, what) => { console.log((ok ? "PASS " : "FAIL ") + what); if (!ok) failed++; };
const conn = await mongoose.createConnection(uri, { dbName: name, serverSelectionTimeoutMS: 8000 }).asPromise();
try {
  // 1. The shared store: counts rise within a window, are separate per key, and the window resets.
  const T0 = Date.now(); let t = T0; // a clock near real time: a 1970 expiry would be deleted at once by the TTL index
   const log = []; const store = new MongoStore("probe:", () => conn.db.collection("ratelimits"), { now: () => t, log: m => log.push(m) });
  store.init({ windowMs: 10_000 }); await store.ready;
  const a1 = await store.increment("a"), a2 = await store.increment("a"), b1 = await store.increment("b");
  check(a1.totalHits === 1 && a2.totalHits === 2 && b1.totalHits === 1, "counts rise per key within a window");
  check(+a2.resetTime === T0 + 10_000, "the window ends one window length after its first hit");
  await store.decrement("a"); check((await store.increment("a")).totalHits === 2, "decrement lowers the count by one");
  t += 10_001; check((await store.increment("a")).totalHits === 1, "after the window the count starts again");
  await store.resetKey("a"); check((await store.increment("a")).totalHits === 1, "resetKey clears the count");
  const parallel = await Promise.all(Array.from({ length: 25 }, () => store.increment("race"))); check(new Set(parallel.map(r => r.totalHits)).size === 25 && Math.max(...parallel.map(r => r.totalHits)) === 25, "25 simultaneous increments give 25 different counts (no lost updates)");
  const indexes = await conn.db.collection("ratelimits").indexes(); check(indexes.some(i => i.key.expireAt === 1 && i.expireAfterSeconds === 0), "the TTL index on expireAt exists");
  check(log.length === 0, "the store reported no database errors");

  // 2. The unique partial index on Result, and whether dup() recognises the real error.
  const R = conn.model("Result", new mongoose.Schema({ user: mongoose.Schema.Types.ObjectId, attempt: { type: String, default: "" }, topic: String }, { autoIndex: false }));
  R.schema.index({ user: 1, attempt: 1, topic: 1 }, { unique: true, partialFilterExpression: { attempt: { $gt: "" } } }); await R.createIndexes();
  const u = new mongoose.Types.ObjectId();
  await R.create({ user: u, attempt: "x1", topic: "t" });
  let err = null; try { await R.create({ user: u, attempt: "x1", topic: "t" }); } catch (e) { err = e; }
  check(!!err && dup(err), "a repeated (user, attempt, topic) is refused and dup() recognises the error from create()");
  err = null; try { await R.insertMany([{ user: u, attempt: "x1", topic: "t" }, { user: u, attempt: "x2", topic: "t" }]); } catch (e) { err = e; }
  check(!!err && dup(err), "dup() recognises the error shape from insertMany()");
  await R.create({ user: u, attempt: "", topic: "t" }); await R.create({ user: u, attempt: "", topic: "t" });
  check(true, "results with an empty attempt id are not covered by the index (two were stored)");
} catch (e) { console.error("The probe stopped:", e?.message || e); failed++; }
finally { try { await conn.dropDatabase(); } catch { } await conn.close(); }
console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed."); process.exit(failed ? 1 : 0);
