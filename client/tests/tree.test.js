import assert from "node:assert/strict"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
import Tree from "../src/lib/tree.js";
// The mind map drawn from a fixture of the shape the server stores: the title first, then every node once, nested as given, in one open list.
const draw = nodes => renderToStaticMarkup(h(Tree, { nodes, title: "Physics notes", name: "Mind map of Physics notes" }));
const out = draw([{ title: "Heat", children: [{ title: "Laws", children: [{ title: "<script>x</script>", children: [] }] }] }, { title: "Waves" }]);
assert.doesNotMatch(out, /<script>/); assert.doesNotMatch(out, /<details|hidden|aria-expanded/, "nothing has to be opened"); assert.match(out, /^<div class="map"><p class="map-t">Physics notes<\/p><ul role="list" aria-label="Mind map of Physics notes">/);
const outlineOf = html => { const found = []; let depth = 0; for (const m of html.matchAll(/<ul|<\/ul>|<div class="map-n">([^<]+)/g)) { if (m[0] === "<ul") depth++; else if (m[0] === "</ul>") depth--; else found.push(`${depth} ${m[1]}`); } return found; };
const MAP = [{ title: "Thermodynamics", children: [{ title: "First law", children: [] }, { title: "Entropy", children: [{ title: "Isolated systems", children: [] }] }] }, { title: "Waves", children: [] }];
assert.deepEqual(outlineOf(draw(MAP)), ["1 Thermodynamics", "2 First law", "2 Entropy", "3 Isolated systems", "1 Waves"]);
// Forty titles, the most the agents service keeps, each of its longest: all are there, whole.
const long = n => `${n} ${"word ".repeat(23)}`.trim(), forty = [0, 1, 2, 3].map(a => ({ title: long(`T${a}`), children: [0, 1, 2].map(b => ({ title: long(`T${a}.${b}`), children: [0, 1].map(c => ({ title: long(`T${a}.${b}.${c}`), children: [] })) })) }));
const all = outlineOf(draw(forty)); assert.equal(all.length, 40); assert.equal(new Set(all).size, 40); assert.ok(all.every(x => x.endsWith("word")));
