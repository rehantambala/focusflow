// The method chooser: every row and its edges, what is switched off or empty, and the two routes that use it.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { skip, start } from "./mongo.mjs";
import { IDS, KINDS, MINUTES, choose } from "../study/choose.js"; import { METHODS } from "../study/week.js";
let app, person, call, stop; before(async () => { if (!skip) ({ app, person, call, stop } = await start("choose", 27900 + (process.pid % 90))); }); after(() => stop?.());
const all = { due: 9, mistakes: 3, unseen: 20, stopHour: 23 }, pick = (days, hour, more) => choose({ days, hour, ...all, ...more }), short = c => [c.reason, ...c.ids, c.kind, c.minutes];

test("every row, at each of its edges", () => {
  const rows = [
    [31, 11, "long-morning", "predict", "recall", "mcq", 40], [31, 12, "long-afternoon", "explain", "mix", "number", 40], [31, 16, "long-afternoon", "explain", "mix", "number", 40], [31, 17, "long-evening", "spaced", "recall", "cards", 25],
    [30, 11, "month-morning", "recall", "explain", "mcq", 40], [30, 12, "month-afternoon", "mix", "sure", "several", 40], [8, 16, "month-afternoon", "mix", "sure", "several", 40], [8, 17, "month-evening", "spaced", "book", "cards", 25], [8, 20, "month-evening", "spaced", "book", "cards", 25],
    [7, 11, "week-morning", "mock", "sure", "mock", 25], [7, 12, "week-afternoon", "book", "mix", "mistakes", 40], [2, 17, "week-evening", "spaced", "sheet", "cards", 25],
    [1, 8, "eve", "book", "sheet", "mistakes", 15], [1, 21, "eve", "book", "sheet", "mistakes", 15], [2, 21, "short", "book", "spaced", "mistakes", 10], [90, 22, "short", "book", "spaced", "mistakes", 10]];
  for (const [d, h, ...want] of rows) assert.deepEqual(short(pick(d, h)), want, `${d} days, ${h} h`);
  assert.deepEqual(short(pick(null, 9)), short(pick(31, 9)), "no exam date is the row for more than 30 days");
});
test("nothing is set after the learner's own stop hour, on the exam day or after it", () => {
  assert.equal(pick(20, 19, { stopHour: 20 }).stop, false); for (const h of [20, 21]) assert.deepEqual([pick(20, h, { stopHour: 20 }).stop, pick(20, h, { stopHour: 20 }).reason], [true, "late"]);
  assert.equal(pick(20, 2, { mode: "late" }).reason, "late", "after midnight, before the day opens"); assert.equal(pick(0, 9).reason, "examday"); assert.equal(pick(-1, 9).reason, "passed"); for (const c of [pick(0, 9), pick(-1, 9)]) assert.deepEqual(c.ids, []);
});
test("a method that is off, or has nothing to give, gives way to the next that fits", () => {
  assert.deepEqual(pick(20, 18, { on: { spacedReview: false } }).ids, ["book", "sheet"]); assert.deepEqual(pick(20, 18, { due: 0 }).ids, ["book"]); assert.deepEqual(pick(20, 18, { mistakes: 0 }).ids, ["spaced", "sheet"]);
  assert.deepEqual(pick(20, 9, { on: { answerFirst: false } }).ids, ["explain", "mix"]); assert.deepEqual(pick(20, 9, { unseen: 0 }).ids, ["recall", "spaced"]); assert.equal(pick(20, 9, { unseen: 0, due: 0 }).kind, "mistakes");
  assert.deepEqual(pick(2, 18, { due: 0, mistakes: 0 }).ids, [], "an evening holds nothing new, so new questions do not stand in"); assert.equal(pick(2, 18, { due: 0 }).changed, true); assert.equal(pick(2, 18).changed, undefined);
  assert.deepEqual(pick(1, 9, { mistakes: 0 }).ids, []); assert.equal(pick(1, 9, { mistakes: 0 }).reason, "eve"); assert.deepEqual(pick(1, 9, { on: { redSheet: false } }).ids, ["book"]); assert.deepEqual(pick(1, 9, { on: { notebook: false } }).ids, []);
});
test("an empty account, and an account with everything off, are answered without a method that cannot work", () => {
  for (const h of [9, 13, 18]) { const c = choose({ days: 40, hour: h }); assert.deepEqual([c.ids, c.kind, c.reason, c.stop], [[], null, "nothing", false]); }
  const off = Object.fromEntries(Object.keys(METHODS).map(k => [k, false])); assert.deepEqual(pick(40, 9, { on: off }).ids, ["explain", "sure"]); assert.deepEqual(pick(40, 18, { on: off }).ids, []);
});
test("at any hour and distance the answer uses known ids, kinds and minutes, and never prose", () => {
  for (let d = -1; d <= 40; d++) for (let h = 0; h < 24; h++) { const c = pick(d, h); assert.ok(c.ids.length <= 2 && c.ids.every(id => IDS.includes(id))); assert.ok(c.stop ? c.minutes === 0 : MINUTES.includes(c.minutes)); assert.ok([null, "cards", "mistakes", "mock", ...KINDS].includes(c.kind)); assert.match(c.reason, /^[a-z-]+$/); }
});

const Q = (q, more = {}) => ({ topic: "Heat", q, options: ["a", "b", "c", "d"], answer: 0, ...more }), utc = new Date().getUTCHours() - 9, ahead = utc > 12 ? utc - 24 : utc, MORNING = `Etc/GMT${ahead < 0 ? "" : "+"}${ahead}`; // where it is now about nine in the morning
const learner = async (more = {}) => { const who = await person(); await app.User.updateOne({ _id: who.id }, { timezone: MORNING, examDate: new Date(Date.now() + 20 * 864e5), ...more }); return who; };
const deck = (who, mcqs, cards = []) => app.Deck.create({ user: who.id, title: "N", status: "ready", mcqs, cards });
test("GET /api/today carries the choice, made from the learner's own material and settings", { skip }, async () => {
  assert.equal((await call(null, "GET", "/today")).s, 401);
  const who = await learner(), other = await learner(); assert.deepEqual((await call(who, "GET", "/today")).d.chosen, { stop: false, ids: [], kind: null, minutes: 40, reason: "nothing" }, "an empty account");
  await deck(other, [Q("theirs")], [{ q: "c", a: "a", topic: "Heat", due: new Date(0) }]); assert.deepEqual((await call(who, "GET", `/today?userId=${other.id}`)).d.chosen.ids, [], "another account's material does not count");
  await deck(who, [Q("one"), Q("hidden", { hidden: true })]); let c = (await call(who, "GET", "/today")).d.chosen; assert.deepEqual([c.ids, c.kind, c.reason], [["recall", "explain"], "mcq", "month-morning"]);
  await call(who, "PATCH", "/me/preferences", { methods: { answerFirst: false } }); c = (await call(who, "GET", "/today")).d.chosen; assert.deepEqual(c.ids, ["explain", "mix"]);
  await app.User.updateOne({ _id: who.id }, { examDate: null }); assert.equal((await call(who, "GET", "/today")).d.chosen.reason, "long-morning");
});
test("GET /api/session takes one kind of question from a fixed list, and gives all kinds when there are too few", { skip }, async () => {
  assert.equal((await call(null, "GET", "/session?kind=mcq")).s, 401); const who = await learner(), several = i => Q("s" + i, { type: "msq", answer: [0, 1] }), number = i => Q("n" + i, { type: "nat", options: undefined, answer: 5 });
  await deck(who, [...Array(6).keys()].flatMap(i => [Q("m" + i), several(i)]).concat(number(0))); const get = async more => (await call(who, "GET", `/session?mode=mixed&minutes=10${more}`)), types = d => [...new Set(d.mixed.map(m => m.type || "mcq"))].sort();
  for (const [kind, type] of [["mcq", "mcq"], ["several", "msq"]]) { const { s, d } = await get(`&kind=${kind}`); assert.equal(s, 200); assert.equal(d.mixed.length, 5); assert.deepEqual(types(d), [type]); }
  const few = await get("&kind=number"); assert.equal(few.s, 200); assert.equal(few.d.mixed.length, 5); assert.ok(types(few.d).length > 1, "one number question is too few");
  for (const bad of ["essay", "MCQ", "", "mcq&kind=number", "constructor"]) { const r = await get(`&kind=${bad}`); assert.equal(r.s, 400, bad); assert.match(r.d.error, /kind of question/); } assert.equal((await get("")).s, 200);
});
test("a method that is switched off is never chosen, whatever the day and the hour", () => {
  for (const [name, ids] of Object.entries({ spacedReview: ["spaced"], redSheet: ["sheet"], mixedPractice: ["mix"], notebook: ["book"], answerFirst: ["recall", "predict"] })) { let before = 0;
    for (const days of [null, 1, 3, 20, 60]) for (let hour = 5; hour < 24; hour++) { const ask = on => choose({ days, hour, due: 3, mistakes: 3, unseen: 3, on }); before += ids.some(id => ask({}).ids.includes(id)); assert.ok(!ids.some(id => ask({ [name]: false }).ids.includes(id)), `${name}, ${days} days, ${hour}:00`); }
    assert.ok(before > 0, `${name} is chosen while it is on`); } });
