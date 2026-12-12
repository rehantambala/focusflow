// Lists the questions learners have reported, most recent first. No names or addresses are printed.
//   node scripts/reports.mjs            (uses MONGO_URL from .env, as the API does)
import { createRequire } from "node:module"; import { fileURLToPath } from "node:url";
const require = createRequire(new URL("../server/package.json", import.meta.url)), mongoose = require("mongoose");
require("dotenv").config({ path: fileURLToPath(new URL("../.env", import.meta.url)), quiet: true });
await mongoose.connect(process.env.MONGO_URL || "mongodb://localhost:27017/focusflow", { serverSelectionTimeoutMS: 5000 });
const rows = await mongoose.connection.collection("reports").aggregate([{ $sort: { at: -1 } },
  { $group: { _id: { deck: "$deck", i: "$qIndex" }, question: { $first: "$question" }, reasons: { $push: "$reason" }, last: { $first: "$at" } } }, { $sort: { last: -1 } }]).toArray();
console.log(`${rows.length} reported question(s)`);
for (const r of rows) console.log(`- [${r.reasons.length} report(s)${r.reasons.length >= 2 ? ", removed from new tests" : ""}] ${r.question.slice(0, 100)}\n    ${r.reasons.join(" | ").slice(0, 300)}`);
await mongoose.disconnect();
