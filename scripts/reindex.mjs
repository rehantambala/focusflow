// Rebuilds the search index of "Ask your notes" from MongoDB, for one account or for all. The agents service must be running.
//   npm run reindex -- --account <address or id>    one account
//   npm run reindex -- --all                        every account
//   add --again to cut the passages and make their vectors afresh, for example after a change of NOTES_CHUNK_CHARS
// Prints counts and short ids only.
process.env.FOCUSFLOW_TEST = "1"; process.env.NOTES_INDEX = "on"; // load the API code without starting the server
const args = process.argv.slice(2), at = args.indexOf("--account"), who = at >= 0 ? args[at + 1] : null, again = args.includes("--again");
if (!who === !args.includes("--all")) { console.error("Give either --account <address or id> or --all."); process.exit(2); }
const { default: mongoose } = await import("../server/node_modules/mongoose/index.js"), app = await import("../server/index.js");
await mongoose.connect(process.env.MONGO_URL || "mongodb://127.0.0.1:27017/focusflow", { serverSelectionTimeoutMS: 5000 });
const account = who && await app.User.findOne(/^[a-f0-9]{24}$/i.test(who) ? { _id: who } : { email: who.trim().toLowerCase() }).select("_id").lean();
if (who && !account) { console.error("No such account."); process.exit(1); }
const began = Date.now(), decks = await app.Deck.find({ status: "ready", ...(account && { user: account._id }) }).select("_id").lean(); let done = 0; const failed = [];
for (const d of decks) if (await app.notes.build(d._id, { keep: !again })) done++; else failed.push(String(d._id).slice(-6));
console.log(`${done} of ${decks.length} upload(s) indexed in ${((Date.now() - began) / 1000).toFixed(1)} s.${failed.length ? ` Not indexed: ${failed.join(", ")}` : ""}`);
await mongoose.disconnect(); process.exit(failed.length ? 1 : 0);
