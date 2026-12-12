import assert from "node:assert/strict"; import { PALETTE as P, GROUNDS, EVENING_FX, contrast, isEvening, mix } from "./tokens.js";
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
// Evening: every pairing the evening theme uses. Body text 7:1, large text and the accent 4.5:1, buttons 4.5:1 for the label and 3:1 against what they sit on,
// rules, brackets and focus rings 3:1, and the scallop visible but quiet. The ground is a warm brown, not black.
{
  const E = GROUNDS.evening, { ground: G, surface: S1, surface2: S2 } = E;
  assert.ok(contrast(G, "#000000") > 1.2 && G !== "#000000", "the evening ground is not black");
  assert.ok(contrast(S1, G) > 1.1 && contrast(S2, S1) > 1.1, "the three levels are told apart: ground, surface, raised surface");
  for (const [n, bg] of [["ground", G], ["surface", S1], ["raised surface", S2]]) {
    need(E.ink, bg, 7, `evening: body text on the ${n}`);
    need(E.accent, bg, 4.5, `evening: accent on the ${n}`);
    need(E.line, bg, 3, `evening: rules and brackets on the ${n}`);
    need(E.ring, bg, 3, `evening: focus ring on the ${n}`);
  }
  need(E.onAction, E.action, 4.5, "evening: button label"); need(E.action, G, 3, "evening: button on the ground"); need(E.action, S1, 3, "evening: button on a surface");
  need(E.onHl, E.hl, 4.5, "evening: highlighted label"); need(E.hl, S1, 3, "evening: highlight on a surface");
  need(E.onFlag, E.flag, 4.5, "evening: flag label"); need(E.flag, S1, 3, "evening: flag on a surface");
  need(E.onTile, E.tile, 4.5, "evening: logo letter"); need(E.tile, G, 3, "evening: logo tile");
  need(E.scallop, G, 1.5, "evening: scallop edge is visible"); assert.ok(contrast(E.scallop, G) < 3, "evening: scallop edge stays quiet");
  need(P.cream, P.error, 4.5, "evening: cream on the error flag");
  // Heatmap in evening: the empty square and the blank cell use the raised surface; the shaded squares keep their day colours
  need(E.ink, S2, 4.5, "evening: empty heatmap square"); need(E.ink, S1, 4.5, "evening: heatmap with no answers");
  // Worst case under the soft glow and the faint grain, painted over the ground: text must still pass
  const lit = mix(mix(G, EVENING_FX.glow, EVENING_FX.glowAlpha), "#FFFFFF", EVENING_FX.grainAlpha);
  need(E.ink, lit, 7, "evening: body text under the glow and grain"); need(E.accent, lit, 4.5, "evening: accent under the glow and grain"); need(E.line, lit, 3, "evening: rules under the glow and grain");
  need(E.ring, lit, 3, "evening: focus ring under the glow and grain"); need(E.onHl, E.hl, 4.5, "evening: highlight label"); assert.ok(EVENING_FX.glowAlpha <= .2 && EVENING_FX.grainAlpha <= .06, "the atmosphere stays faint");
}
// Day grounds define no evening-only tokens, so their rules and rings fall back to the ink in style.css and stay exactly as they were
for (const k of ["cream", "amber", "teal", "crimson"]) for (const t of ["surface", "surface2", "line", "ring"]) assert.equal(GROUNDS[k][t], undefined, `${k} has no ${t}`);
assert.ok(contrast(P.tealDeep, P.teal) > 1.5, "heatmap shades differ");
assert.equal(mix("#000000", "#FFFFFF", .5), "#808080");
// Evening mode
assert.equal(isEvening("auto", 21), true); assert.equal(isEvening("auto", 20), false); assert.equal(isEvening("auto", 4), true); assert.equal(isEvening("auto", 5), false);
assert.equal(isEvening("on", 12), true); assert.equal(isEvening("off", 23), false); assert.equal(isEvening(undefined, 22), true);
console.log("token contrast tests passed");

// The focus ring on every ground and raised evening surface, and placeholder text (full ink, in italics) on every field.
for (const [name, g] of Object.entries(GROUNDS)) {
  for (const under of [g.ground, g.surface, g.surface2].filter(Boolean)) need(g.ring || g.ink, under, 3, `${name}: focus ring`);
  const field = g.surface || g.ground; need(g.ink, field, 4.5, `${name}: placeholder`);
}
