import assert from "node:assert/strict"; import { buttonWidth, keepButtonDrawn } from "../src/lib/gsi.js";
assert.deepEqual([320.6, 400, 460, 0].map(buttonWidth), [320, 400, 400, 0]);

const fires = {}, off = [];
const Watch = name => class { constructor(f) { fires[name] = f; } observe() {} disconnect() { off.push(name); } };
const box = { clientWidth: 460, cleared: 0, replaceChildren() { this.cleared++; } }, root = { dataset: {} }, drawn = [];
const stop = keepButtonDrawn(box, { renderButton: (el, o) => drawn.push(o.width) }, { Resize: Watch("size"), Mutation: Watch("theme"), root, frame: f => f(), cancel: () => {} });
assert.deepEqual(drawn, [400]);
fires.size(); assert.deepEqual(drawn, [400]); // same width: not drawn again
box.clientWidth = 280; fires.size(); assert.deepEqual(drawn, [400, 280]);
root.dataset.theme = "evening"; fires.theme(); assert.deepEqual(drawn, [400, 280, 280]);
box.clientWidth = 0; fires.size(); assert.equal(drawn.length, 3);
assert.equal(box.cleared, 3); // the old button is removed before each drawing
stop(); assert.deepEqual(off, ["size", "theme"]);
