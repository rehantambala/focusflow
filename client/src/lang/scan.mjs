/* global process, console, URL */
// Finds the visible English text in the screens: what goes through t() (the keys), what is defined at module level and translated where
// it is shown, and anything left hard-coded. Used by lang.test.js and by `node src/lang/scan.mjs` to list keys for translators.
// Not part of the app bundle.
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module"; import { STEPS } from "../landing/story.js";
const require = createRequire(import.meta.url), espree = require("espree"), estraverse = require("estraverse");
export const SCREENS = ["landing/Landing.jsx", "Shell.jsx", "screens/Test.jsx", "ui/Heatmap.jsx", "ui/PlanSetup.jsx", "ui/parts.jsx", "ui/Explain.jsx", "lib/session.js", "screens/Session.jsx", "screens/Practice.jsx", "screens/Notebook.jsx", "screens/Ask.jsx", "lib/ask.js", "lib/chosen.js", "screens/Today.jsx", "screens/Progress.jsx", "ui/charts.jsx", "ui/EndOfDay.jsx", "screens/Methods.jsx", "lib/methodcards.js", "screens/Settings.jsx", "screens/Plan.jsx", "screens/Materials.jsx", "screens/Rooms.jsx", "ui/StateCard.jsx", "screens/PracticeMenu.jsx", "screens/RedSheet.jsx", "ui/screen.jsx", "lib/methods.js", "lib/notebook.js", "ui/Report.jsx", "ui/study.jsx", "screens/Length.jsx", "ui/Source.jsx",
  "ui/Guard.jsx", "public/Public.jsx", "public/pages.js", "ui/Foot.jsx", "ui/Consent.jsx", "ui/DeleteAccount.jsx", "public/Accept.jsx", "lib/openexams.js", "lib/made.js", "landing/problem.js", "screens/Help.jsx", "screens/Learn.jsx", "screens/Check.jsx", "lib/checking.js", "App.jsx", "ui/ui.jsx", "ui/Board.jsx", "ui/DatePicker.jsx", "lib/planform.js", "lib/heat.js", "lib/testdraft.js", "lib/dates.js", "lib/api.js", "lib/i18n.js"];
const ATTRS = new Set(["aria-label", "placeholder", "title", "alt", "label", "aria-description", "aria-roledescription"]);
const SKIP_CALLS = new Set(["t", "require", "api", "fetch", "matchMedia", "querySelector", "querySelectorAll", "getElementById", "emit", "on", "off",
  "setItem", "getItem", "setAttribute", "getAttribute", "toLocaleString", "toLocaleDateString", "toLocaleTimeString", "startsWith", "endsWith", "includes",
  "split", "replace", "test", "match", "append", "set", "get", "has"]);
const TECHNICAL = new Set(["className", "style", "key", "type", "href", "id", "role", "name", "src", "rel", "target", "method", "autoComplete", "inputMode", "pattern",
  "accept", "d", "viewBox", "htmlFor", "lang", "dir", "tone", "kind", "variant", "size", "align", "as", "to", "route", "value", "defaultValue"]);
const PLURALS = new Set(["plural", "n", "count", "many"]);   // helpers that join a number to a word: the words must come through t()
const SKIP_OBJECTS = new Set(["console", "localStorage", "sessionStorage", "document", "socket"]);
export const visible = s => /[A-Za-z]{2,}/.test(s) && /[a-z]/.test(s) && !/^[a-z0-9_.\-/#:?=&%]+$/.test(s) && !/^(https?:|\/|\.|#|var\(|--)/.test(s.trim())
  && !/[{}]|\bpx\b|\brem\b|:\s*[^\s;]+;/.test(s) && !/^[a-z]+(-[a-z]+)*( [a-z]+(-[a-z]+)*)*$/.test(s.trim());
const words = s => /[A-Za-z]{2,}[ ,.:?][ ]?[a-z]{2,}/.test(s) || sentence(s);   // two English words in a row, or a sentence
const sentence = s => visible(s) && /^[A-Z0-9"“(]/.test(s.trim()) && (/\s/.test(s.trim()) || /[.?:…]$/.test(s.trim()) || /^[A-Z][a-z]+$/.test(s.trim()));

// What an expression between tags can show: any word in it must come through t(), even a short one such as "min".
function shownIn(e, at, hard) {
  const word = s => /[A-Za-z]{2,}/.test(s) && s.toLowerCase() !== "focusflow";   // the name of the app stays
  if (e.type === "Literal" && typeof e.value === "string" && word(e.value)) hard.push(`${at(e)} "${e.value}"`);
  if (e.type === "TemplateLiteral") { if (e.quasis.some(q => word(q.value.cooked))) hard.push(`${at(e)} \`${e.quasis.map(q => q.value.cooked).join("…")}\``); e.expressions.forEach(x => shownIn(x, at, hard)); }
  if (e.type === "ConditionalExpression") { shownIn(e.consequent, at, hard); shownIn(e.alternate, at, hard); }
  if (e.type === "LogicalExpression") { shownIn(e.right, at, hard); if (e.operator !== "&&") shownIn(e.left, at, hard); }
}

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
        if (c.type === "Identifier" && name === "tn") {   // tn(n, one, many, vars): both forms are keys
          for (const a of node.arguments.slice(1, 3)) { if (a.type === "Literal") keys.add(a.value); else hard.push(`${at(a)} a count phrase must be a literal`); a.isKey = true; }
          return;
        }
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
      if (node.type === "JSXExpressionContainer" && /^JSX(Element|Fragment)$/.test(parent.type)) shownIn(node.expression, at, hard);
      if (node.type === "JSXText" && /[A-Za-z]{2,}/.test(node.value) && node.value !== "FocusFlow") hard.push(`${at(node)} text "${node.value.trim()}"`);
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
// Words the screens look up by a value that is not written out where it is used.
const BY_VALUE = ["Analyst", "Planner", "All topics", "Pasted text", "hours", "days", "page", "pages", "slide", "slides", "sheet", "sheets", "part", "parts", "section", "sections", "picture", "pictures", ...STEPS.flatMap(x => x.slice(1))];
const NOT_SHOWN = /agents token|No such job|^Ask for|log\.$|^\{s1\} took|JSON file\. They are listed|has no page for downloading|^The records under "agentCalls"/;   // between the server and the agents, or in the notes inside the downloaded JSON file: never on a screen
// Sentences the server and the agents send to the screen. Values become {s1}, {s2}..., which is how said() in i18n.js finds them.
export function serverText() {
  const out = new Set(), dir = new URL("../../../server/", import.meta.url), sentenceLike = /^[A-Z][^\n]*\s[^\n]*\.$/;
  for (const f of ["", "study/", "intake/", "core/"].flatMap(d => readdirSync(new URL(d, dir)).map(x => d + x)).filter(x => x.endsWith(".js") && !/eslint/.test(x))) {
    estraverse.traverse(espree.parse(readFileSync(new URL(f, dir), "utf8"), { ecmaVersion: "latest", sourceType: "module" }), { fallback: "iteration", enter(n) {
      if (n.type === "ImportDeclaration" || (n.type === "CallExpression" && n.callee.object?.name === "console")) return this.skip();
      if (n.type === "Literal" && typeof n.value === "string" && sentenceLike.test(n.value)) out.add(n.value);
      if (n.type === "TemplateLiteral" && n.expressions.length) { const s = n.quasis.map((q, i) => (i ? `{s${i}}` : "") + q.value.cooked).join(""); if (sentenceLike.test(s)) out.add(s); } } });
  }
  for (const f of ["extract", "service", "cascade"]) for (const m of readFileSync(new URL(`../../../agents/${f}.py`, import.meta.url), "utf8").matchAll(/(?:Refused\(|HTTPException\(\d+, |"why": |why=)f?"((?:[^"\\])*)"/g)) {
    let i = 0; out.add(m[1].replace(/\{[^}]*\}/g, () => `{s${++i}}`)); }
  return [...out].filter(k => !NOT_SHOWN.test(k));
}
export function all() {
  const out = { keys: new Set(), top: new Set(), hard: [] };
  for (const f of SCREENS) { const r = scan(f); r.keys.forEach(k => out.keys.add(k)); r.top.forEach(k => out.top.add(k)); out.hard.push(...r.hard); }
  serverText().forEach(k => out.top.add(k)); BY_VALUE.forEach(k => out.top.add(k));
  return out;
}
if (import.meta.url === `file://${process.argv[1]}`) { const r = all(); console.log(JSON.stringify({ keys: [...r.keys].sort(), top: [...r.top], hard: r.hard }, null, 1)); }
