// How often one account may file its uploads again. Real route and a temporary MongoDB.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs";
delete process.env.AGENTS_REFILE_PER_HOUR; let person, call, stop; before(async () => { if (!skip) ({ person, call, stop } = await start("refile", 27600 + (process.pid % 90))); }); after(() => stop?.());
test("an upload may be filed again ten times an hour for each account", { skip }, async () => {
  const who = await person(), codes = []; for (let i = 0; i < 11; i++) codes.push((await call(who, "POST", `/decks/${"a".repeat(24)}/refile`, {})).s);
  assert.deepEqual([...new Set(codes.slice(0, 10))], [404]); assert.equal(codes[10], 429); assert.equal((await call(await person(), "POST", `/decks/${"a".repeat(24)}/refile`, {})).s, 404);
});
