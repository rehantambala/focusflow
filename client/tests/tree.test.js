import assert from "node:assert/strict"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
import Tree from "../src/lib/tree.js";
const out = renderToStaticMarkup(h(Tree, { nodes: [{ title: "Heat", children: [{ title: "Laws", children: [{ title: "<script>x</script>", children: [] }] }] }, { title: "Waves" }] }));
assert.equal((out.match(/<details/g) || []).length, 2); assert.equal((out.match(/<details open/g) || []).length, 1, "only the first level starts open");
assert.equal((out.match(/<summary/g) || []).length, 2); assert.match(out, /<span class="leaf">Waves<\/span>/); assert.doesNotMatch(out, /<script>/);
// The mind map drawn from a fixture of the shape the server stores: every title once, nested as given.
const MAP = [{ title: "Thermodynamics", children: [{ title: "First law", children: [] }, { title: "Entropy", children: [{ title: "Isolated systems", children: [] }] }] }, { title: "Waves", children: [] }];
const drawn = renderToStaticMarkup(h(Tree, { nodes: MAP, label: n => n.title })), outline = [];
let depth = 0; for (const m of drawn.matchAll(/<ul|<\/ul>|(?:<summary>|<span class="leaf">)([^<]+)/g)) { if (m[0] === "<ul") depth++; else if (m[0] === "</ul>") depth--; else outline.push(`${depth} ${m[1]}`); }
assert.deepEqual(outline, ["1 Thermodynamics", "2 First law", "2 Entropy", "3 Isolated systems", "1 Waves"]);
