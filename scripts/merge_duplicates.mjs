// Finds uploads that are the same file (the same content hash) for the same person, and merges them.
//   node scripts/merge_duplicates.mjs            dry run: lists what would be merged, changes nothing
//   node scripts/merge_duplicates.mjs --apply    keeps one upload of each set and removes the others
// Of each set the upload with the most reviewed cards is kept (then the oldest). An extra upload that holds reviewed cards is never removed.
// No names, addresses or file text are printed; uploads are named by their short ids.
process.env.FOCUSFLOW_TEST = "1"; process.env.NOTES_INDEX ||= "on"; // load the API code without starting the server; a removed upload also leaves the search index
const apply = process.argv.includes("--apply"), { default: mongoose } = await import("../server/node_modules/mongoose/index.js");
const app = await import("../server/index.js");
await mongoose.connect(process.env.MONGO_URL || "mongodb://127.0.0.1:27017/focusflow", { serverSelectionTimeoutMS: 5000 });
const decks = (await app.Deck.find({ status: "ready" }).select("_id user fileHash cards.lastReview cards.memory").lean()).filter(d => d.fileHash), sets = new Map();
for (const d of decks) { const k = `${d.user}:${d.fileHash}`; sets.set(k, [...(sets.get(k) || []), d]); }
const reviewed = d => (d.cards || []).filter(c => c.lastReview || c.memory).length, short = d => String(d._id).slice(-6);
let removed = 0, kept = 0, lines = [];
for (const set of [...sets.values()].filter(s => s.length > 1)) {
  const [keep, ...extra] = set.sort((a, b) => reviewed(b) - reviewed(a) || String(a._id).localeCompare(String(b._id)));
  for (const d of extra) {
    if (reviewed(d) > 0) { kept++; lines.push(`kept ${short(d)}: same file as ${short(keep)}, but it holds ${reviewed(d)} reviewed card(s)`); continue; }
    lines.push(`${apply ? "removed" : "would remove"} ${short(d)}: same file as ${short(keep)} (${reviewed(keep)} reviewed card(s) kept there)`);
    if (apply) { const gone = await app.Deck.findOneAndDelete({ _id: d._id }); if (gone) await app.removeDeck(gone); }
    removed++;
  }
}
console.log(`${decks.length} ready upload(s) with a content hash; ${[...sets.values()].filter(s => s.length > 1).length} set(s) of duplicates.`);
for (const l of lines) console.log(l);
console.log(`${apply ? "Removed" : "Would remove"} ${removed}; kept ${kept} because of reviews.${apply ? "" : " Nothing was changed. Run again with --apply to merge."}`);
await mongoose.disconnect(); process.exit(0);
