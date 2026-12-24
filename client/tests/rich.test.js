import assert from "node:assert/strict"; import { createElement as h } from "react"; import { renderToStaticMarkup } from "react-dom/server";
import Rich, { dollars } from "../src/lib/rich.js";
const show = (text, inline) => renderToStaticMarkup(h(Rich, { text, inline }));

// Nothing in model output or in notes may become an element, a handler or a link.
const PAYLOADS = ['<script>alert(1)</script>', '<img src=x onerror="alert(1)">', '[click](javascript:alert(1))', '<iframe src="//evil.example"></iframe>', '![x](https://evil.example/p.png)',
  '<a href="https://evil.example" onclick="x()">go</a>', '$\\href{javascript:alert(1)}{x}$', '$\\url{javascript:alert(1)}$', '$\\htmlData{onerror=alert(1)}{x}$', '<style>body{display:none}</style>'];
for (const payload of PAYLOADS) for (const inline of [false, true]) {
  const out = show(payload, inline), tags = out.match(/<[a-z][^>]*>/gi) || [];
  assert.ok(!tags.some(t => /^<(script|img|iframe|a|style|object|embed|form)\b/i.test(t)), `element from ${payload}: ${out}`);
  assert.ok(!tags.some(t => /\son\w+=|\shref=|\ssrc=|javascript:/i.test(t)), `handler or address from ${payload}: ${tags.join("")}`);
}
assert.match(show("Speed is $v = \\frac{d}{t}$."), /class="katex"/); assert.match(show("Speed is \\(v\\)."), /class="katex"/);
assert.match(show("$$E = mc^2$$"), /katex-display/); assert.match(show("\\[E = mc^2\\]"), /katex/);
const water = show("$\\ce{2H2 + O2 -> 2H2O}$"); assert.match(water, /class="katex"/); assert.doesNotMatch(water, /katex-error/);
assert.doesNotMatch(show("one *word*", true), /<p>/); assert.match(show("one *word*", true), /<em>word<\/em>/);
assert.equal(dollars("a \\(x\\) b"), "a $x$ b"); assert.equal(dollars("a \\[x\\] b $$y$$").replace(/\n/g, "|"), "a |$$|x|$$| b |$$|y|$$|");
