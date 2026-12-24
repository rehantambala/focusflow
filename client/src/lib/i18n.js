// Interface text in English, Hindi and Telugu. Keys are the English wording.
// The Hindi and Telugu wording has not been reviewed by a native speaker; see docs/STATUS.md.
import { session } from "./api.js";
// The Hindi and Telugu resource files (lang/hi.js, lang/te.js) are loaded on demand, so English readers do not download them.
// English needs no file at run time: the key is the English text (lang/en.js lists every key, for the tests and for translators).
const FILES = { Hindi: () => import("../lang/hi.js"), Telugu: () => import("../lang/te.js") };
let loaded = {};
export async function loadLanguage(language) {
  if (FILES[language] && !loaded[language]) loaded = { ...loaded, [language]: (await FILES[language]()).default };
}
const languageNow = () => { try { return session.user()?.language; } catch { return undefined; } };
// t("Read {n} of {total} pages.", { n, total }): the words come from the learner's language, the values are filled in afterwards.
export const t = (key, vars) => {
  const lang = languageNow(), text = loaded[lang]?.[key] || key;
  return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(vars, k) ? String(vars[k]) : m)) : text;
};
// A phrase with a count in it. Both forms are whole phrases, so that each language can place the number where it belongs.
export const tn = (n, one, many, vars) => t(n === 1 ? one : many, { n, ...vars });
// "A", "A and B", "A, B and C".
export const list = items => (items.length > 1 ? t("{first} and {last}", { first: items.slice(0, -1).join(", "), last: items.at(-1) }) : items[0] || "");
// Text written by the server or the agents (errors, reasons, day notes). It arrives in English. A message with values in it is found by its
// template, whose placeholders are named {s1}, {s2} and so on. Anything unknown is shown as it came.
const templates = {};
export function said(text) {
  const lang = languageNow(), words = loaded[lang];
  if (!words || typeof text !== "string") return text;
  if (Object.hasOwn(words, text)) return words[text];
  templates[lang] ||= Object.keys(words).filter(k => k.includes("{s1}")).map(k => [k, new RegExp(`^${k.split(/\{s\d\}/).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)")}$`)]);
  for (const [key, re] of templates[lang]) { const m = re.exec(text); if (m) return t(key, Object.fromEntries(m.slice(1).map((v, i) => [`s${i + 1}`, Object.hasOwn(words, v) ? words[v] : v]))); }
  return text;
}
// The locale for dates and month names.
export const locale = () => ({ Hindi: "hi-IN", Telugu: "te-IN" })[languageNow()] || "en-GB";
