// The place in "Check what we read", and what is said of a page that was hard to read. The store is a parameter so that this runs under plain Node.
import { t } from "./i18n.js";
const KEY = "ff.check";
const held = store => { try { const x = JSON.parse(store.getItem(KEY)); return x && typeof x.deck === "string" && Number.isInteger(x.n) ? x : null; } catch { return null; } };
export const dropPlace = store => { try { store.removeItem(KEY); } catch { /* nothing to remove */ } };
// With text: what was typed on page n is kept on this device. Without: what was kept for that page, if anything.
export function keepPlace(store, deck, n, text) {
  if (text === undefined) { const x = held(store); return x?.deck === deck && x.n === n && typeof x.text === "string" ? x.text : undefined; }
  try { store.setItem(KEY, JSON.stringify({ deck, n, text })); } catch { /* the text stays on the page */ }
}
// Where to begin: the page being typed when the learner left, otherwise the first page not yet checked, otherwise the last.
export function placeIn(store, deck, pages) {
  const x = held(store), at = x?.deck === deck ? pages.findIndex(p => p.n === x.n) : -1; if (at >= 0) return at;
  const next = pages.findIndex(p => !p.checked); return next >= 0 ? next : pages.length - 1;
}
// What was wrong with the page, and what to do about it.
export function problemLines(kind) {
  if (kind === "faint") return [t("This page is dark, so some of it may be missing."), t("Compare every line with your own copy.")];
  if (kind === "dark") return [t("This page was not read: the picture is too dark."), t("Type its text here, or photograph it again in better light and add the new picture as another file.")];
  if (kind === "blank") return [t("This page looks blank."), t("If it is, leave the text empty and go on. If not, type its text here.")];
  if (kind === "large") return [t("This page was not read: its picture is too large."), t("Type its text here, or save the picture smaller and add it as another file.")];
  if (kind === "later") return [t("This page was not read: the model did not answer."), t("Type its text here, or leave it empty now and read it again later from Materials.")];
  if (kind) return [t("This page was not read: no writing could be made out."), t("Type its text here, or photograph it again, flat and in focus, and add the new picture as another file.")];
  return null;
}
