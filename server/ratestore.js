// A rate-limit store that keeps its counts in MongoDB, so every API process shares them (express-rate-limit's own store is per process).
// Switched on with RATE_LIMIT_STORE=mongo. One document per key: { _id, hits, resetAt (ms), expireAt (Date, removed by a TTL index) }.
// If the database fails, the request is let through and the failure is logged (at most once a minute): a database fault must not lock everyone out.
export class MongoStore {
  localKeys = false;
  constructor(prefix, getCollection, { log = console.error, now = () => Date.now() } = {}) { this.prefix = prefix; this.col = getCollection; this.log = log; this.now = now; this.lastLog = -Infinity; }
  init(options) { this.windowMs = options.windowMs; this.ready = Promise.resolve(this.col().createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 })).catch(e => this.fail("index", e)); }
  fail(what, e) { if (this.now() - this.lastLog > 60_000) { this.lastLog = this.now(); this.log(`Rate-limit store (${what}) failed; requests are let through until it recovers: ${e?.name || "Error"} ${e?.code ?? ""}`); } }
  key(k) { return this.prefix + k; }
  async increment(k) {
    const now = this.now(), live = { $gt: [{ $ifNull: ["$resetAt", 0] }, now] };
    try {
      const d = await this.col().findOneAndUpdate({ _id: this.key(k) }, [
        { $set: { hits: { $cond: [live, { $add: [{ $ifNull: ["$hits", 0] }, 1] }, 1] }, resetAt: { $cond: [live, "$resetAt", now + this.windowMs] } } },
        { $set: { expireAt: { $toDate: { $add: ["$resetAt", 60_000] } } } }], { upsert: true, returnDocument: "after" });
      return { totalHits: d.hits, resetTime: new Date(d.resetAt) };
    } catch (e) { this.fail("increment", e); return { totalHits: 1, resetTime: new Date(now + this.windowMs) }; }
  }
  async decrement(k) { try { await this.col().updateOne({ _id: this.key(k), hits: { $gt: 0 } }, { $inc: { hits: -1 } }); } catch (e) { this.fail("decrement", e); } }
  async resetKey(k) { try { await this.col().deleteOne({ _id: this.key(k) }); } catch (e) { this.fail("reset", e); } }
}
