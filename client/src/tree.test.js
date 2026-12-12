import assert from "node:assert/strict"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
import Tree from "./tree.js";
const out = renderToStaticMarkup(h(Tree, { nodes: [{ title: "Heat", children: [{ title: "Laws", children: [{ title: "<script>x</script>", children: [] }] }] }, { title: "Waves" }] }));
assert.equal((out.match(/<details/g) || []).length, 2); assert.equal((out.match(/<details open/g) || []).length, 1, "only the first level starts open");
assert.equal((out.match(/<summary/g) || []).length, 2); assert.match(out, /<span class="leaf">Waves<\/span>/); assert.doesNotMatch(out, /<script>/);
