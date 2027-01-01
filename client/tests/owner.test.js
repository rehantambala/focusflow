// The owner's own facts. `npm run build:production` runs this file with NODE_ENV=production before it builds, and stops while a fact is missing.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { HOSTS, OWNER, blanks } from "../src/lib/owner.js";
const release = process.env.NODE_ENV === "production";
test("a blank fact is found by its name", () => {
  const full = { server: { company: "A", region: "b" }, files: { company: "E", region: "f" }, database: { company: "C", region: "d" } }; assert.deepEqual(blanks({ name: "N", email: "e" }, full), []);
  assert.deepEqual(blanks({ name: "N", email: "" }, { ...full, files: { company: "", region: "f" }, database: { company: "C", region: " " } }), ["owner email", "files company", "database region"]);
});
test("the name, the address and the hosts are filled in; a production build needs the regions as well", () => {
  assert.match(OWNER.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/); const left = blanks(OWNER, HOSTS);
  assert.deepEqual(release ? left : left.filter(x => !x.endsWith(" region")), [], "fill these in, in client/src/lib/owner.js");
});
test("the app, the files and the database each have their own entry", () => {
  assert.deepEqual(Object.entries(HOSTS).map(([k, h]) => [k, h.company]), [["server", "Amazon Web Services"], ["files", "Amazon S3"], ["database", "MongoDB Atlas"]]);
});
test("the production build runs this check first", () => {
  assert.match(JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).scripts["build:production"], /^NODE_ENV=production node --test tests\/owner\.test\.js && vite build$/);
});
