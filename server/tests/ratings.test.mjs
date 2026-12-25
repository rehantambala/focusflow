// How many chapter ratings one account may keep. A chapter has one rating; a new one replaces it. Real routes and a temporary MongoDB.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs";
delete process.env.MAX_SELF_RATINGS; let app, person, call, stop; before(async () => { if (!skip) ({ app, person, call, stop } = await start("ratings", 26800 + (process.pid % 90))); }); after(() => stop?.());
const list = (from, n, v = 1) => Object.fromEntries(Array.from({ length: n }, (_, i) => ["chapter-" + (from + i), v]));
test("500 ratings are kept, the next chapter is refused, and those that are there can still change", { skip }, async () => {
  const who = await person(), put = ratings => call(who, "PUT", "/plan/ratings", { ratings }), held = async () => (await app.User.findById(who.id).lean()).selfRatings;
  for (const [from, n] of [[0, 200], [200, 200], [400, 99]]) assert.equal((await put(list(from, n))).s, 200); assert.equal((await held()).length, 499);
  const over = await put(list(499, 2)); assert.deepEqual([over.s, over.d.code], [409, "full"]); assert.match(over.d.error, /500 chapters/); assert.equal((await held()).length, 499, "nothing of it is stored");
  assert.equal((await put(list(499, 1))).s, 200); assert.equal((await put(list(500, 1))).s, 409); assert.equal((await put(list(0, 200, 3))).s, 200); const now = await held(); assert.equal(now.length, 500); assert.equal(now.filter(([, v]) => v === 3).length, 200, "one rating for each chapter");
  const plan = await call(who, "POST", "/plan/rebuild", { within: { value: 20, unit: "days" }, syllabus: "none", selfRatings: list(900, 1) }); assert.equal(plan.s, 409); assert.equal((await app.User.findById(who.id).lean()).planSettings, undefined);
});
test("a list already over the limit can be changed, but not grow", { skip }, async () => {
  const who = await person({ selfRatings: Object.entries(list(0, 600)) }); assert.equal((await call(who, "PUT", "/plan/ratings", { ratings: list(0, 3, 2) })).s, 200); assert.equal((await call(who, "PUT", "/plan/ratings", { ratings: list(700, 1) })).s, 409);
});
