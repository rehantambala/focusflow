// The counters behind the daily limits on model calls: one document for each person and one for the whole service. Every change is a single atomic update in
// MongoDB, so requests that arrive together, or in different API processes, cannot all pass on the same count.
// { _id, used: completed calls and those now running, tried: the same with failures, resetAt: when this day ends, startedAt: removed 48 hours after it (the index is with the model) }
import crypto from "node:crypto"; import mongoose from "mongoose"; import { dup, normEmail } from "./security.js";

export const SERVICE = "service"; // the key of the count for the whole service
// A person's key is a salted hash of the address and not the account's id, so that a deleted account registered again finds the same count. The address cannot be read from it.
export const counterKey = (email, salt) => crypto.createHash("sha256").update(`${salt}\n${normEmail(email)}`).digest("hex");

// Takes n calls (one, unless told otherwise) if both counts stay within their limits. Returns the counter, or null when there is none left. The day in progress keeps its own end, so a change of time zone does not start a new one.
export async function reserve(Counter, key, limit, resetAt, n = 1, now = new Date()) {
  await Counter.updateOne({ _id: key, resetAt: mongoose.trusted({ $lte: now }) }, { $set: { used: 0, tried: 0, resetAt, startedAt: now } });
  const take = upsert => Counter.findOneAndUpdate({ _id: key, used: mongoose.trusted({ $lte: limit.used - n }), tried: mongoose.trusted({ $lte: limit.tried - n }) },
    { $inc: { used: n, tried: n }, $setOnInsert: { resetAt, startedAt: now } }, { upsert, returnDocument: "after" }).lean();
  // The counter exists but is full, or another request made it a moment ago: the insert is refused, and one more try without it tells which.
  try { return await take(true); } catch (e) { if (!dup(e)) throw e; return take(false); }
}
// Corrects a reservation once the call has ended. A reservation from a day that is already over changes nothing.
export const settle = (Counter, held, used, tried) => (used || tried ? Counter.updateOne({ _id: held._id, resetAt: held.resetAt }, { $inc: { used, tried } }) : null);
