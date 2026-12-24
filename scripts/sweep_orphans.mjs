// Finds answers that carry the id of a deleted upload, with the results and scores built from them.
//   node scripts/sweep_orphans.mjs            dry run: counts what would change, changes nothing
//   node scripts/sweep_orphans.mjs --apply    removes them and works the totals out again (server/study/answers.js)
// Results and scores hold no upload id, so they are reached through the answers of their attempt. Answers with no upload id are left alone.
// Counts only: no names, addresses, ids or file text are printed.
process.env.FOCUSFLOW_TEST = "1"; // load the API code without starting the server
const apply = process.argv.includes("--apply"), { default: mongoose } = await import("../server/node_modules/mongoose/index.js");
const app = await import("../server/index.js");
await mongoose.connect(process.env.MONGO_URL || "mongodb://127.0.0.1:27017/focusflow", { serverSelectionTimeoutMS: 5000, autoIndex: false, autoCreate: false });
// The answers are read before the uploads, so that an upload made while this runs is not taken for a deleted one.
const answers = await app.Attempt.find({}).select("user deck").lean(), held = new Set((await app.Deck.find({}).select("user").lean()).map(d => `${d.user}:${d._id}`)), orphans = new Map();
for (const a of answers) if (a.user && a.deck && !held.has(`${a.user}:${a.deck}`)) orphans.set(String(a.user), (orphans.get(String(a.user)) || new Set()).add(a.deck));
const n = { attempts: 0, results: 0, resultSet: 0, scores: 0, scoreSet: 0, uncorrected: 0 };
for (const [user, decks] of orphans) {
  const out = await app.removeAnswers(new mongoose.Types.ObjectId(user), [...decks], { apply, legacy: false });
  for (const k in n) n[k] += out[k].length;
}
console.log(`${answers.length} stored answer(s); ${[...orphans.values()].reduce((t, s) => t + s.size, 0)} deleted upload(s) still named, in ${orphans.size} account(s).`);
console.log(`${apply ? "Removed" : "Would remove"}: ${n.attempts} answer(s), ${n.results} result(s), ${n.scores} score(s). ${apply ? "Recalculated" : "Would recalculate"}: ${n.resultSet} result(s), ${n.scoreSet} score(s).`);
if (n.uncorrected) console.log(`${n.uncorrected} score(s) use a rule that is no longer known and are not corrected.`);
if (!apply) console.log("Nothing was changed. Run again with --apply to remove them.");
await mongoose.disconnect(); process.exit(0);
