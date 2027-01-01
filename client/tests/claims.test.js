// The numbers and the names on the public pages are those of the code, and docs/CLAIMS.md lists every section of every page.
import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { PAGES } from "../src/public/pages.js"; import { OWNER } from "../src/lib/owner.js"; import { MARKS } from "../src/lib/session.js"; import { RULES } from "../../server/study/exams.js"; import { publicAt } from "../src/lib/pages.js";
const read = p => readFileSync(new URL("../../" + p, import.meta.url), "utf8"), server = read("server/index.js"), ingest = read("server/intake/ingest.js");
const words = page => JSON.stringify(PAGES[page].sections);

test("the privacy page states the times that the server keeps", () => {
  const p = words("privacy");
  for (const name of ["agentCallSchema", "cardCheckSchema"]) assert.match(server, new RegExp(`${name}\\.index\\(\\{ at: 1 \\}, \\{ expireAfterSeconds: 90 \\* 86400 \\}`)); assert.match(p, /after 90 days/);
  assert.match(server, /allowanceSchema\.index\(\{ startedAt: 1 \}, \{ expireAfterSeconds: 48 \* 3600 \}/); assert.match(p, /48 hours/);
  assert.match(server, /WEEK = 7 \* 86400/); assert.match(p, /seven days/); assert.match(server, /SESSION_MAX_DAYS \|\| undefined, 1, 3650, 30\)/); assert.match(p, /30 days/);
  const windows = [...server.matchAll(/limiter\((\d+) \* 60e3/g)].map(m => +m[1]); assert.ok(windows.length > 3 && Math.max(...windows) <= 60, "no count of attempts lasts longer than an hour");
});
test("the limits on a file are those of ingest.js", () => {
  const mb = ingest.match(/MAX_UPLOAD_MB, (\d+)\)/)[1], pages = ingest.match(/MAX_PAGES, (\d+)\)/)[1]; assert.equal(mb, "50"); assert.equal(pages, "300");
  for (const page of ["security", "help"].filter(x => PAGES[x])) assert.ok(words(page).includes(`${mb} MB and ${pages} pages`), page);
});
test("each page has an address, and docs/CLAIMS.md names each of its sections", () => {
  const list = read("docs/CLAIMS.md");
  for (const [page, p] of Object.entries(PAGES)) { assert.equal(publicAt("#" + page), page); const part = list.split(/^## /m).find(x => x.startsWith(p.title + "\n")); assert.ok(part, p.title);
    const named = new Set([...part.matchAll(/^\| ([a-z, ]+) \|/gm)].flatMap(m => m[1].split(", "))); for (const [id] of p.sections) assert.ok(named.has(id), `${page}/${id} is not in docs/CLAIMS.md`); }
});
test("nothing on the pages is a draft, a boast or a promise about the law", () => assert.doesNotMatch(JSON.stringify(PAGES), /draft|not yet decided|bank-grade|100%|compl(y|ies|iant)|certif|award|trusted by|never uses/i));
test("security.txt names the owner's address and has not run out", () => {
  const s = read("client/public/.well-known/security.txt"), ends = new Date(s.match(/^Expires: (.+)$/m)[1]); assert.ok(s.includes(`Contact: mailto:${OWNER.email}\n`)); assert.ok(ends > new Date(), "Expires has passed: read the file again and set a new date"); assert.ok(ends - Date.now() < 366 * 86400e3, "no more than a year ahead");
});
test("the marks on the Help page are those of the server", () => { const { right, wrong } = RULES.generic.certainty; for (const [level, got] of Object.entries(MARKS)) assert.deepEqual(got, [right[level], wrong[level]]); });
