/* global process, console, URL */
// Finds the visible English text in the screens: what goes through t() (the keys), what is defined at module level and translated where
// it is shown, and anything left hard-coded. Used by lang.test.js and by `node src/lang/scan.mjs` to list keys for translators.
// Not part of the app bundle.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url), espree = require("espree"), estraverse = require("estraverse");
export const SCREENS = ["Landing.jsx", "Shell.jsx", "Test.jsx", "Heatmap.jsx", "PlanSetup.jsx", "parts.jsx", "session.js"];
const ATTRS = new Set(["aria-label", "placeholder", "title", "alt", "label", "aria-description", "aria-roledescription"]);
const SKIP_CALLS = new Set(["t", "require", "api", "fetch", "matchMedia", "querySelector", "querySelectorAll", "getElementById", "emit", "on", "off",
  "setItem", "getItem", "setAttribute", "getAttribute", "toLocaleString", "toLocaleDateString", "toLocaleTimeString", "startsWith", "endsWith", "includes",
  "split", "replace", "test", "match", "append", "set", "get", "has"]);
const TECHNICAL = new Set(["className", "style", "key", "type", "href", "id", "role", "name", "src", "rel", "target", "method", "autoComplete", "inputMode", "pattern",
  "accept", "htmlFor", "lang", "dir", "tone", "kind", "variant", "size", "align", "as", "to", "route", "value", "defaultValue"]);
const PLURALS = new Set(["plural", "n", "count", "many"]);   // helpers that join a number to a word: the words must come through t()
const SKIP_OBJECTS = new Set(["console", "localStorage", "sessionStorage", "document", "socket"]);
export const visible = s => /[A-Za-z]{2,}/.test(s) && /[a-z]/.test(s) && !/^[a-z0-9_.\-/#:?=&%]+$/.test(s) && !/^(https?:|\/|\.|#|var\(|--)/.test(s.trim())
  && !/[{}]|\bpx\b|\brem\b|:\s*[^\s;]+;/.test(s) && !/^[a-z]+(-[a-z]+)*( [a-z]+(-[a-z]+)*)*$/.test(s.trim());
const words = s => /[A-Za-z]{2,}[ ,.:?][ ]?[a-z]{2,}/.test(s) || sentence(s);   // two English words in a row, or a sentence
const sentence = s => visible(s) && /^[A-Z0-9"“(]/.test(s.trim()) && (/\s/.test(s.trim()) || /[.?:]$/.test(s.trim()) || /^[A-Z][a-z]+$/.test(s.trim()));

export function scan(file) {
  const src = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const ast = espree.parse(src, { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true }, range: true, loc: true });
  const keys = new Set(), top = new Set(), hard = [], depth = [];
  const at = n => `${file}:${n.loc.start.line}`;
  estraverse.traverse(ast, {
    fallback: "iteration",
    enter(node, parent) {
      if (/Function/.test(node.type)) depth.push(node);
      if (node.type === "ImportDeclaration" || node.isKey) return this.skip();
      if (node.type === "CallExpression") {
        const c = node.callee, name = c.type === "Identifier" ? c.name : c.property?.name;
        if (c.type === "Identifier" && name === "t") {
          const take = a => { if (a?.type === "Literal") keys.add(a.value); else if (a?.type === "ConditionalExpression") { take(a.consequent); take(a.alternate); } else if (a?.type === "LogicalExpression") { take(a.left); take(a.right); } };
          take(node.arguments[0]);
          if (node.arguments[0]) node.arguments[0].isKey = true;   // the key is not scanned again; the values filled in after it are, as they may hold text
          return;
        }
        if (c.type === "Identifier" && PLURALS.has(name)) for (const a of node.arguments) if (a.type === "Literal" && typeof a.value === "string" && /[a-z]{2,}/.test(a.value)) hard.push(`${at(a)} plural word "${a.value}"`);
        if ((c.type === "Identifier" && SKIP_CALLS.has(name)) || (c.type === "MemberExpression" && (SKIP_OBJECTS.has(c.object?.name) || SKIP_CALLS.has(name)))) return this.skip();
      }
      if (node.type === "JSXAttribute") {
        if (!ATTRS.has(node.name.name)) {   // a component's own text props (head, sub, text...) are visible too
          if (!TECHNICAL.has(node.name.name) && node.value?.type === "Literal" && sentence(String(node.value.value))) hard.push(`${at(node)} ${node.name.name}="${node.value.value}"`);
          if (node.value?.type !== "JSXExpressionContainer" || TECHNICAL.has(node.name.name)) return this.skip();
          return;
        }
        if (node.value?.type === "Literal" && visible(node.value.value)) hard.push(`${at(node)} ${node.name.name}="${node.value.value}"`);
        return;
      }
      if (node.type === "JSXText" && /[A-Za-z]{2,}/.test(node.value)) hard.push(`${at(node)} text "${node.value.trim()}"`);
      if (node.type === "Literal" && typeof node.value === "string" && sentence(node.value)) {
        if ((parent.type === "Property" && parent.key === node) || parent.type === "BinaryExpression" || parent.type === "SwitchCase" || (parent.type === "MemberExpression" && parent.property === node)) return;
        if (!depth.length) top.add(node.value); else hard.push(`${at(node)} "${node.value}"`);
      }
      if (node.type === "TemplateLiteral" && parent.type !== "TaggedTemplateExpression" && words(node.quasis.map(q => q.value.cooked).join(" "))) {
        if (!depth.length) top.add(src.slice(...node.range)); else hard.push(`${at(node)} \`${node.quasis.map(q => q.value.cooked).join("…")}\``);
        return this.skip();
      }
    },
    leave(node) { if (/Function/.test(node.type)) depth.pop(); },
  });
  return { keys: [...keys], top: [...top], hard };
}
export function all() {
  const out = { keys: new Set(), top: new Set(), hard: [] };
  for (const f of SCREENS) { const r = scan(f); r.keys.forEach(k => out.keys.add(k)); r.top.forEach(k => out.top.add(k)); out.hard.push(...r.hard); }
  return out;
}
if (import.meta.url === `file://${process.argv[1]}`) { const r = all(); console.log(JSON.stringify({ keys: [...r.keys].sort(), top: [...r.top], hard: r.hard }, null, 1)); }
