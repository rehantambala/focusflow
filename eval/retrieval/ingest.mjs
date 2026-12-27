// Loads a corpus as accounts and uploads into a database, then indexes every upload through the app's own code (notes.build). usage: node ingest.mjs <repo> <corpus> <map.json> [limit]
import { readFileSync, writeFileSync } from "node:fs"; import { performance } from "node:perf_hooks";
process.env.FOCUSFLOW_TEST = "1"; process.env.NOTES_INDEX = "on";
const [repo, corpus, mapFile, limit] = process.argv.slice(2), { default: mongoose } = await import(`${repo}/server/node_modules/mongoose/index.js`), app = await import(`${repo}/server/index.js`);
await mongoose.connect(process.env.MONGO_URL); await Promise.all(Object.values(mongoose.models).map(m => m.init().catch(() => {})));
const held = JSON.parse(readFileSync(`${corpus}/owners.json`, "utf8")), map = { owners: {}, docs: {} }, ids = []; let n = 0;
for (const [o, docs] of Object.entries(held)) {
  const u = await app.User.create({ email: `qa-${o.toLowerCase()}@example.com`, exam: "Other" }); map.owners[o] = u.id;
  const take = limit ? docs.slice(0, Math.max(0, +limit - n)) : docs; n += take.length;
  const decks = take.map(d => ({ _id: new mongoose.Types.ObjectId(), user: u._id, title: d, status: "ready", cards: [], mcqs: [] }));
  if (decks.length) { await app.Deck.insertMany(decks); await app.Material.insertMany(decks.map(d => ({ user: u._id, deck: String(d._id), unit: "page", total: 1, pages: [{ n: 1, text: readFileSync(`${corpus}/documents/${d.title}.txt`, "utf8"), route: "local" }] }))); }
  for (const d of decks) { map.docs[d.title] = String(d._id); ids.push(d._id); }
}
writeFileSync(mapFile, JSON.stringify(map)); console.log(`${ids.length} uploads stored; indexing`);
const t = performance.now(); let ok = 0, said = t; for (const d of ids) { if (await app.notes.build(d)) ok++; if (performance.now() - said > 15000) { said = performance.now(); console.log(`${ok}/${ids.length} ${(ok / ((said - t) / 1000)).toFixed(1)} documents/s`); } }
const s = (performance.now() - t) / 1000, passages = await app.Passage.countDocuments({});
console.log(JSON.stringify({ documents: ok, failed: ids.length - ok, passages, seconds: +s.toFixed(1), documentsPerSecond: +(ok / s).toFixed(1), passagesPerSecond: +(passages / s).toFixed(1) }));
await mongoose.disconnect(); process.exit(0);
