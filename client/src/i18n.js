// Interface text for the shared controls, in English, Hindi and Telugu. Keys are the English wording.
// The Hindi and Telugu wording has not been reviewed by a native speaker; see docs/STATUS.md.
import { session } from "./api.js";
const D = {};   // the shared-control words now live in lang/hi.js and lang/te.js
// The Hindi and Telugu resource files (lang/hi.js, lang/te.js) are loaded on demand, so English readers do not download them.
// English needs no file at run time: the key is the English text (lang/en.js lists every key, for the tests and for translators).
const FILES = { Hindi: () => import("./lang/hi.js"), Telugu: () => import("./lang/te.js") };
let loaded = {};
export async function loadLanguage(language) {
  if (FILES[language] && !loaded[language]) loaded = { ...loaded, [language]: (await FILES[language]()).default };
}
const languageNow = () => { try { return session.user()?.language; } catch { return undefined; } };
// t("Read {n} of {total} pages.", { n, total }): the words come from the learner's language, the values are filled in afterwards.
export const t = (key, vars) => {
  const lang = languageNow(), text = loaded[lang]?.[key] || D[lang]?.[key] || key;
  return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(vars, k) ? String(vars[k]) : m)) : text;
};
