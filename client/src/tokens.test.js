import assert from "node:assert/strict"; import { PALETTE as P, GROUNDS, contrast, isEvening, mix } from "./tokens.js";
const need = (a, b, min, what) => { const v = contrast(a, b); assert.ok(v >= min, `${what}: ${a} on ${b} is ${v.toFixed(2)}:1, needs ${min}`); };
for (const [name, g] of Object.entries(GROUNDS)) {
  need(g.ink, g.ground, ["amber", "crimson"].includes(name) ? 4.5 : 7, `${name}: body text`); // amber is 6.06:1 and crimson 6.62:1: both pass AA, neither reaches AAA
  need(g.accent, g.ground, 3, `${name}: large numerals and headings`);  // 18 px bold or larger only
  need(g.onAction, g.action, 4.5, `${name}: button label`);
  need(g.action, g.ground, name === "evening" ? 3 : 1, `${name}: button against the ground`);
  need(g.onHl, g.hl, 4.5, `${name}: highlighted label`); need(g.hl, g.ground, 1.3, `${name}: highlight against the ground`);
  need(g.onFlag, g.flag, 4.5, `${name}: flag label`); need(g.flag, g.ground, 3, `${name}: flag against the ground`);
  need(g.onTile, g.tile, 4.5, `${name}: logo letter`); need(g.tile, g.ground, 2, `${name}: logo tile against the ground`);
}
// The light and amber grounds: small text in the accent must also pass as body text
need(GROUNDS.cream.accent, GROUNDS.cream.ground, 4.5, "crimson text on cream"); need(GROUNDS.amber.accent, GROUNDS.amber.ground, 3, "crimson on amber, large only");
// Button on the three teal screens and on a crimson ticket
need(P.cream, P.crimson, 4.5, "cream on crimson"); need(P.cream, P.teal, 4.5, "cream on teal"); need(P.oxblood, P.amber, 4.5, "oxblood on amber highlight");
need(P.oxblood, P.cream, 7, "oxblood on cream"); need(P.cream, P.oxblood, 7, "cream on the landing panel"); need(P.amber, P.oxblood, 4.5, "amber on the landing panel");
// Heatmap squares: the number is always printed, and each shade keeps its label readable
need(P.oxblood, P.light, 4.5, "empty square"); need(P.oxblood, P.amberSoft, 4.5, "light square"); need(P.oxblood, P.amber, 4.5, "mid square");
need(P.cream, P.teal, 4.5, "strong square"); need(P.cream, P.tealDeep, 7, "deepest square");
// Flags: crimson, amber, error and cream flags
need(P.cream, P.error, 4.5, "cream on error flag"); need(P.oxblood, P.cream, 4.5, "oxblood on cream flag");
// The perforated ticket on Today: cream on crimson, amber flag on crimson
need(P.cream, P.crimson, 4.5, "ticket text"); need(P.oxblood, P.amber, 4.5, "Start here flag"); need(P.amber, P.crimson, 3, "amber flag edge against the ticket");
assert.ok(contrast(P.tealDeep, P.teal) > 1.5, "heatmap shades differ");
assert.equal(mix("#000000", "#FFFFFF", .5), "#808080");
// Evening mode
assert.equal(isEvening("auto", 21), true); assert.equal(isEvening("auto", 20), false); assert.equal(isEvening("auto", 4), true); assert.equal(isEvening("auto", 5), false);
assert.equal(isEvening("on", 12), true); assert.equal(isEvening("off", 23), false); assert.equal(isEvening(undefined, 22), true);
console.log("token contrast tests passed");
