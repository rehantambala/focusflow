import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
const { LIMIT, askBody, askState, passageLine } = await import("../src/lib/ask.js"), read = p => readFileSync(new URL(p, import.meta.url), "utf8");
test("only what is needed is sent, and the limit is the server's", async () => {
  assert.deepEqual(askBody("  What is a lens? ", []), { question: "What is a lens?" }); assert.deepEqual(askBody("Q", ["a"]), { question: "Q", decks: ["a"] });
  assert.match(read("../../server/study/ask.js"), new RegExp(`QUESTION_CHARS = ${LIMIT}\\b`)); });
test("an answer without a quotation is not shown as found", () => {
  const searched = { decks: 2, passages: 9 }; assert.equal(askState({ found: true, answer: "A", citations: [{ page: 1 }], searched }).state, "found");
  assert.deepEqual(askState({ found: true, answer: "A", citations: [], searched }), { state: "none", data: { found: true, answer: "A", citations: [], searched } }); assert.deepEqual(askState({ found: false }).data.searched, { decks: 0, passages: 0 }); });
test("a limit is told apart from a failure, with the reason given", () => {
  assert.deepEqual(askState(null, Object.assign(new Error("Wait a moment."), { status: 429 })), { state: "limit", message: "Wait a moment." }); assert.equal(askState(null, new Error("offline")).state, "error"); assert.equal(askState(null, Object.assign(new Error("x"), { status: 503 })).state, "error"); });
test("a passage is named by its upload and page", () => assert.equal(passageLine("Optics.pdf", 3), "Optics.pdf, page 3"));
test("the screen is reached from Learn, and is a small line of the menu, not one of its main pages", () => {
  assert.match(read("../src/screens/Learn.jsx"), /href="#app\/ask"/); const shell = read("../src/Shell.jsx"), list = n => new RegExp(`const ${n} = (.*);`).exec(shell)[1]; assert.ok(!list("MAIN").includes('"ask"')); assert.ok(list("MORE").includes('"ask"')); });
