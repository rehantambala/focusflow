import assert from "node:assert/strict"; import fs from "node:fs"; import { PALETTE as P, GROUNDS, contrast, isEvening, mix } from "../src/theme/tokens.js";
// A token written as rgba() is laid over what it sits on before it is measured.
const flat = (c, under) => { const m = /^rgba\((\d+),(\d+),(\d+),([.\d]+)\)$/.exec(c); return m ? mix(under, "#" + m.slice(1, 4).map(v => (+v).toString(16).padStart(2, "0")).join(""), +m[4]) : c; };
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
// Flags: crimson, amber, error and cream flags
need(P.cream, P.error, 4.5, "cream on error flag"); need(P.oxblood, P.cream, 4.5, "oxblood on cream flag");
// The perforated ticket on Today: cream on crimson, amber flag on crimson
need(P.cream, P.crimson, 4.5, "ticket text"); need(P.oxblood, P.amber, 4.5, "Start here flag"); need(P.amber, P.crimson, 3, "amber flag edge against the ticket");
// Evening: the values are the screen concept's, and every pairing the theme uses passes. Body text 7:1, the accent and every chip and button label 4.5:1, rules, buttons and focus rings 3:1.
{
  const E = GROUNDS.evening, G = E.ground;
  assert.deepEqual([G, E.ink, E.surface, E.soft, E.line, E.shadow, E.shadowHot, E.accent], ["#1B0B0E", "#FBFAF4", "#2A1418", "#241014", "rgba(251,250,244,.72)", "rgba(251,250,244,.2)", "rgba(254,185,20,.38)", "#FEB914"]);
  const concept = fs.readFileSync(new URL("../../design/concept.html", import.meta.url), "utf8").match(/html\[data-th=eve\]\{([^}]*)\}/)[1];
  for (const [name, v] of [["bg", G], ["fg", E.ink], ["card", E.surface], ["soft", E.soft], ["ln", E.line], ["sh", E.shadow], ["shh", E.shadowHot], ["acc", E.accent]]) assert.ok(`${concept};`.includes(`--${name}:${v};`), `--${name} is the concept's`);
  for (const [n, bg] of [["ground", G], ["card", E.surface], ["quiet panel", E.soft]]) {
    need(E.ink, bg, 7, `evening: body text on the ${n}`); need(E.accent, bg, 4.5, `evening: accent on the ${n}`);
    need(flat(E.line, bg), bg, 3, `evening: rules and borders on the ${n}`); need(E.ring, bg, 3, `evening: focus ring on the ${n}`); need(E.action, bg, 3, `evening: button on the ${n}`);
    need(E.hl, bg, 3, `evening: highlight on the ${n}`); need(E.flag, bg, 3, `evening: flag on the ${n}`); need(E.tile, bg, 3, `evening: the F of the mark on the ${n}`);
  }
  // Every chip: flags and the day count, the fixed flag colours, and the chips that sit on a hero.
  for (const [n, a, b] of [["flag and day count", E.onFlag, E.flag], ["highlight and active tab", E.onHl, E.hl], ["button", E.onAction, E.action], ["amber chip", P.oxblood, P.amber], ["cream chip", P.oxblood, P.cream], ["oxblood chip", P.cream, P.oxblood], ["teal chip", P.cream, P.teal], ["crimson chip", P.cream, P.crimson], ["error chip", P.cream, P.error]]) need(a, b, 4.5, `evening: ${n}`);
  for (const k of ["heroAmber", "heroCrimson", "heroTeal", "heroSoft"]) { need(P.cream, E[k], 4.5, `evening: text on ${k}`); need(E.moon, E[k], 3, `evening: the moon on ${k}`); }
  need(E.scallop, G, 1.5, "evening: scallop edge is visible"); assert.ok(contrast(E.scallop, G) < 3, "evening: scallop edge stays quiet");
}
// By day the frame's own chip and bars: cream on oxblood, the active tab, and the road's two halves told apart from their dashes.
need(P.cream, P.oxblood, 4.5, "day count"); need(P.amber, P.crimson, 3, "dashes ahead"); need(P.cream, P.teal, 3, "dashes behind");
// Day grounds define no evening-only tokens, so their rules and rings fall back to the ink in style.css and stay exactly as they were
for (const k of ["cream", "amber", "teal", "crimson"]) for (const t of ["surface", "soft", "line", "ring", "shadow"]) assert.equal(GROUNDS[k][t], undefined, `${k} has no ${t}`);
assert.ok(contrast(P.tealDeep, P.teal) > 1.5, "heatmap shades differ");
assert.equal(mix("#000000", "#FFFFFF", .5), "#808080");
// Evening mode
assert.equal(isEvening("auto", 21), true); assert.equal(isEvening("auto", 20), false); assert.equal(isEvening("auto", 4), true); assert.equal(isEvening("auto", 5), false);
assert.equal(isEvening("on", 12), true); assert.equal(isEvening("off", 23), false); assert.equal(isEvening(undefined, 22), true);
console.log("token contrast tests passed");

// The focus ring on every ground and raised evening surface, and placeholder text (full ink, in italics) on every field.
for (const [name, g] of Object.entries(GROUNDS)) {
  for (const under of [g.ground, g.surface, g.soft].filter(Boolean)) need(g.ring || g.ink, under, 3, `${name}: focus ring`);
  const field = g.surface || g.ground; need(g.ink, field, 4.5, `${name}: placeholder`);
}

// Press, hover and focus feedback: the token block and block (m) of style.css.
{
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8"), bare = s => s.replace(/\/\*[^]*?\*\//g, "");
  const cut = (from, to) => { const a = css.indexOf(from), b = to ? css.indexOf(to, a) : css.length; assert.ok(a > 0 && b > a, from); return bare(css.slice(a, b)); };
  const tokens = cut("/* ---------- Feedback tokens", "/* ---------- end of feedback tokens"), block = cut("/* ---------- (m) Press, hover and focus");
  const BASELINE = 0; assert.ok((bare(css).match(/transition(-property)?:\s*all\b/g) || []).length <= BASELINE, "no transition: all is added");
  for (const t of ["--dur-press:100ms", "--dur-hover:160ms", "--dur-state:240ms", "--dur-enter:400ms", "--ease-out:cubic-bezier(0.22,1,0.36,1)", "--ease-spring:var(--ease-out)"]) assert.ok(tokens.includes(t), t);
  // The spring: at most 16 stops, one overshoot of at most 1.04, and it ends at rest.
  const stops = tokens.match(/@supports[^{]*\{:root\{--ease-spring:linear\(([^)]*)\)/)[1].split(",").map(parseFloat);
  assert.ok(stops.length <= 16 && stops[0] === 0 && stops.at(-1) === 1); const peak = Math.max(...stops), top = stops.indexOf(peak); assert.ok(peak > 1 && peak <= 1.04);
  assert.ok(stops.every((v, i) => !i || (i <= top ? v > stops[i - 1] : v < stops[i - 1] && v >= 1)), "it rises once and settles once");
  // Every time and easing in the block is a token, and only listed properties are given a transition.
  assert.doesNotMatch(block, /\d(ms|s)\b/); assert.doesNotMatch(block.replace(/var\(--ease-\w+\)/g, ""), /cubic-bezier|steps\(|\bease\b|\blinear\b/);
  const MAY = ["transform", "translate", "background-color", "color", "border-color"];
  for (const [, list] of block.matchAll(/transition:([^;}]*)/g)) for (const one of list.split(",")) { assert.ok(MAY.includes(one.trim().split(" ")[0]), one); assert.match(one, /var\(--dur-[a-z]+\) var\(--ease-(out|spring)\)$/); }
  for (const [, list] of block.matchAll(/transition-(?:duration|timing-function):([^;}]*)/g)) assert.match(list, /^var\(--(dur|ease)-[a-z]+\)$/);
  for (const [, a] of block.matchAll(/animation:([^;}]*)/g)) if (a !== "none") assert.match(a, /^as-\w+ (calc\()?var\(--dur-\w+\).* var\(--ease-out\)/);
  // An easing named "linear" elsewhere: only the lines that had it before (progress, loops, the sky).
  assert.equal((bare(css).replace(tokens, "").match(/[\s,]linear(?=[\s,;}])/g) || []).length, 5, "no new linear easing");
  // Hover rules sit inside the hover query. The one exception takes older hover marks away where nothing hovers.
  const parts = [...block.matchAll(/@media \(hover:(hover|none)\)\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)], outside = parts.reduce((s, m) => s.replace(m[0], ""), block);
  assert.deepEqual(parts.map(m => m[1]), ["hover", "none"]); assert.doesNotMatch(outside, /:hover/); for (const [, body] of parts[1][2].matchAll(/\{([^}]*)\}/g)) assert.match(body, /^(text-decoration:none|clip-path:inset\(0 100% 0 0\))$/);
  // Movement is written under html.fx, which is absent under reduced motion; what is left there holds things still.
  const rules = s => [...s.replace(/@keyframes [\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g, "").replace(/@media[^{]*\{/g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => [m[1].trim(), m[2]]);
  for (const [sel, body] of rules(block)) if (/(^|;)(transform|translate|scale|rotate|animation|transition):(?!none)/.test(body)) assert.match(sel, /^html\.fx /, sel);
  assert.ok(rules(block).some(([sel, body]) => sel.startsWith("html:not(.fx) :is(.tk,.tk .st,.tk .st svg)") && body === "transform:none!important"), "the plain ticket arrow is held still");
  // Every interactive class has a transition, a press and a focus ring.
  const CLASSES = [".tk", ".lk", ".brand", ".skip", ".rl>a", ".rl>button", ".rate button", ".theme-toggle", ".tab", ".ib", ".dp-open", ".dp-pop button", "a.op", "button.op", "label.op", ".wk-pick", ".topics button", ".sec-h button", "dialog.sheet .ops a", ".in", 'input[type="checkbox"]'];
  const has = (sel, c) => sel.split(/:is\(|\)|,/).some(x => x.trim() === c) || sel.startsWith(c + ":"), where = (state, prop) => rules(block).filter(([sel, body]) => sel.includes(state) && body.includes(prop)).map(r => r[0]);
  for (const c of CLASSES) {
    assert.ok(where(":focus-visible", "outline:2px solid var(--").some(x => has(x, c)), `${c}: focus ring`); assert.ok(rules(block).some(([x, body]) => body.startsWith("transition:transform") && has(x, c)), `${c}: transition`);
    if (c !== ".in") assert.ok(where(":active", "transform:scale(").some(x => has(x, c) && /:not\(\[disabled\],\[aria-disabled="true"\],\[aria-busy="true"\]\):active/.test(x)), `${c}: press`);
  }
  assert.doesNotMatch(block, /outline:(none|0)|box-shadow/);
  // The hover colours: button labels keep 4.5:1, and text on the 10% wash keeps 4.5:1 on every ground.
  for (const [name, g] of Object.entries(GROUNDS)) { need(g.onAction, mix(g.action, P.oxblood, .18), 4.5, `${name}: button label on hover`); for (const under of [g.ground, g.surface].filter(Boolean)) need(g.ink, mix(under, g.ink, .1), 4.5, `${name}: text on the hover wash`); }
  need(P.cream, mix(P.error, P.oxblood, .18), 4.5, "danger button on hover"); need(P.cream, mix(P.crimson, P.cream, .1), 4.5, "ticket text on the hover wash"); need(P.oxblood, P.amber, 4.5, "skip link on hover");
  need(P.oxblood, mix(P.cream, P.oxblood, .1), 4.5, "tab on hover");
}
