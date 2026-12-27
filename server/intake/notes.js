// The search index of a learner's notes. MongoDB holds each passage with its vector; the agents service holds a copy in one file for each account
// (agents/notes.py), which may be lost at any time and is sent again from here. The state of each upload's index is kept with the upload, so work that
// a restart cut short is found and done again. A failure here never fails the upload. Nothing here logs a question or a passage.
import { randomUUID } from "node:crypto"; import mongoose from "mongoose"; import { stripRepeated } from "./ingest.js";

const SLICE = 60_000;       // characters sent in one request to be cut into passages and given vectors
const TRIES = 5, WAIT_MS = 5 * 60e3; // a failed index is tried again after 5, 10, 15 and 20 minutes; then "Try again" or npm run reindex
export const RETRY = { tries: TRIES, wait: WAIT_MS };

export function slicesOf(pages, size = SLICE) {
  const out = []; let room = 0;
  for (const p of pages) {
    if (!p.text?.trim()) continue;
    for (let at = 0; at < p.text.length; at += size) { const text = p.text.slice(at, at + size); if (!out.length || room < text.length) { out.push([]); room = size; } out.at(-1).push({ n: p.n, text }); room -= text.length; }
  }
  return out;
}

// call(path, body): one request to the agents service, which throws when it is not answered. keyOf(user): the name of the account's file.
export function notesIndex({ Deck, Material, Passage, Removal, call, keyOf, fault }) {
  const waiting = new Set(); let working = null, now = null;
  const mark = (deck, set) => Deck.updateOne({ _id: deck }, { $set: Object.fromEntries(Object.entries(set).map(([k, v]) => [`notesIndex.${k}`, v])) });
  const exists = async deck => !!(await Deck.findOne({ _id: deck }).select("_id").lean());

  // Sends the kept passages of one upload to the agents service.
  async function load(user, deck, run) {
    const rows = await Passage.find({ user, deck, run }).sort("place").lean();
    await call("/index", { account: keyOf(user), deck, passages: rows.map(p => ({ page: p.page, text: p.text, vector: Buffer.from(p.vector.buffer ?? p.vector).toString("base64") })) });
    return rows.length;
  }

  // Removes one upload from MongoDB and from the account's file. What the agents service could not do is written down and done later.
  async function remove(user, deck) {
    await Passage.deleteMany({ user, deck });
    try { await call("/index/remove", { account: keyOf(user), deck }); } catch { await Removal.updateOne({ account: keyOf(user), deck }, { $set: { at: new Date() } }, { upsert: true }); }
  }
  async function removeAccount(user) {
    await Passage.deleteMany({ user });
    try { await call("/index/remove", { account: keyOf(user) }); } catch { await Removal.updateOne({ account: keyOf(user), deck: "" }, { $set: { at: new Date() } }, { upsert: true }); }
  }

  // Makes the passages of one upload and puts them in the index. keep: use the passages already kept, when there are any.
  async function build(deck, { keep = false } = {}) {
    const d = await Deck.findOne({ _id: deck }).select("user status notesIndex").lean(); if (!d || d.status !== "ready") return false;
    const id = String(d._id), user = d.user;
    try {
      await mark(id, { state: "indexing", at: new Date() });
      const run = keep && d.notesIndex?.run && (await Passage.exists({ user, deck: id, run: d.notesIndex.run })) ? d.notesIndex.run : randomUUID();
      let made = d.notesIndex?.made;
      if (run !== d.notesIndex?.run) {
        const material = await Material.findOne({ user, deck: id }).lean(); let place = 0;
        for (const pages of slicesOf(stripRepeated(material?.pages || []))) {
          const out = await call("/passages", { pages }); made = out.made;
          if (!(await exists(id))) break;
          await Passage.insertMany(out.passages.map(p => ({ user, deck: id, run, place: place++, page: p.page, text: p.text, vector: Buffer.from(p.vector, "base64") })));
        }
      }
      const passages = await load(user, id, run);
      await Passage.deleteMany({ user, deck: id, run: mongoose.trusted({ $ne: run }) });
      const kept = await mark(id, { state: "ready", at: new Date(), run, made, passages, tries: 0, why: null });
      if (!kept.matchedCount) { await remove(user, id); return false; } // deleted while it was being indexed
      return true;
    } catch (e) {
      fault("notes not indexed:", e);
      const tries = (d.notesIndex?.tries || 0) + 1;
      const kept = await mark(id, { state: "failed", at: new Date(), tries, retryAt: new Date(Date.now() + tries * WAIT_MS), why: String(e?.why || e?.name || "Error").slice(0, 60) }).catch(() => null);
      if (kept && !kept.matchedCount) await remove(user, id).catch(x => fault("notes not removed:", x));
      return false;
    }
  }

  // One upload at a time, in the background. An upload that changes while it is being indexed is done again.
  async function work() { while (waiting.size) { now = waiting.values().next().value; waiting.delete(now); await build(now); } now = null; working = null; }
  function soon(deck) { waiting.add(String(deck)); working ||= Promise.resolve().then(work).catch(e => { working = null; fault("notes index:", e); }); return working; }

  // Uploads without a finished index (older ones, those a restart cut short, and failures whose time has come), and removals still to be made.
  async function sweep(at = new Date()) {
    for (const r of await Removal.find({}).limit(200).lean()) {
      try { await call("/index/remove", { account: r.account, ...(r.deck && { deck: r.deck }) }); await Removal.deleteOne({ _id: r._id }); } catch (e) { fault("notes not removed:", e); break; } }
    for (const d of await Deck.find({ status: "ready", "notesIndex.state": mongoose.trusted({ $ne: "ready" }) }).select("_id notesIndex").lean()) {
      const x = d.notesIndex; if (String(d._id) === now) continue;
      if (x?.state === "failed" && (x.tries >= TRIES || x.retryAt > at)) continue;
      soon(d._id);
    }
  }
  return { build, load, remove, removeAccount, soon, sweep, idle: () => working || Promise.resolve() };
}
