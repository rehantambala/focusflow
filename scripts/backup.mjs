// Backs up the database with mongodump, and with --test restores the file into a temporary database, compares the counts and drops it.
//   node scripts/backup.mjs [folder]          (default ./backups, which git ignores)
//   node scripts/backup.mjs [folder] --test
// MONGO_URL comes from the environment or .env. Uploaded files are not in the database: copy UPLOAD_DIR or the S3 bucket as well.
import { createRequire } from "node:module"; import { execFileSync } from "node:child_process"; import { mkdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url"; import { join } from "node:path";
const require = createRequire(new URL("../server/package.json", import.meta.url)), mongoose = require("mongoose");
require("dotenv").config({ path: fileURLToPath(new URL("../.env", import.meta.url)), quiet: true });
const url = new URL(process.env.MONGO_URL || "mongodb://127.0.0.1:27017/focusflow"), db = url.pathname.slice(1) || "focusflow";
const args = process.argv.slice(2), test = args.includes("--test"), folder = args.find(a => !a.startsWith("--")) || fileURLToPath(new URL("../backups", import.meta.url));
mkdirSync(folder, { recursive: true, mode: 0o700 });
const file = join(folder, `${db}-${new Date().toISOString().replace(/[:.]/g, "-")}.gz`);
// The address goes in through the environment of a config on standard input, so that a password does not show in the process list.
const run = (tool, extra) => execFileSync(tool, ["--config=/dev/stdin", ...extra], { input: `uri: ${JSON.stringify(url.href)}\n`, stdio: ["pipe", "ignore", "ignore"] });
run("mongodump", [`--archive=${file}`, "--gzip"]);
console.log(`Saved ${file} (${Math.round(statSync(file).size / 1024)} KB)`);
if (test) {
  const copy = `${db}_restore_test_${process.pid}`;
  const counts = async name => { const c = mongoose.connection.useDb(name).db; const out = {};
    for (const { name: n } of await c.listCollections({}, { nameOnly: true }).toArray()) out[n] = await c.collection(n).countDocuments(); return out; };
  await mongoose.connect(url.href, { serverSelectionTimeoutMS: 5000 });
  try {
    run("mongorestore", [`--archive=${file}`, "--gzip", `--nsInclude=${db}.*`, `--nsFrom=${db}.*`, `--nsTo=${copy}.*`]);
    const before = await counts(db), after = await counts(copy), differ = Object.keys(before).filter(k => before[k] !== after[k]);
    console.log(`Restored into ${copy}: ${Object.keys(after).length} collections, ${Object.values(after).reduce((a, b) => a + b, 0)} documents.`);
    if (differ.length) { console.error(`Counts differ in: ${differ.join(", ")} (writes during the backup can cause this).`); process.exitCode = 1; }
    else console.log("Every collection has the same count as the original.");
  } finally { await mongoose.connection.useDb(copy).dropDatabase(); await mongoose.disconnect(); }
}
