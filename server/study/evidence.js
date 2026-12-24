// Every card and question points back to the upload: the page and a short span copied from it. The span is checked here, against the
// page's own text; what cannot be found there is not trusted.
export const QUOTE_CHARS = 200;
const LEAST = 12; // a shorter span could be found almost anywhere

// Spacing, plus the differences a copy often brings: curly quotes and dashes, dollar signs round formulas, a word split at a line end, letter case.
export const plain = v => String(v ?? "").normalize("NFC").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/\$/g, "")
  .replace(/(\p{L})-\s*\n\s*(\p{L})/gu, "$1$2").replace(/\s+/g, " ").trim().toLowerCase();

export function sourceOf(item, pages) {
  const quote = String(item?.quote ?? "").trim().replace(/^["“]+|["”]+$/g, "").slice(0, QUOTE_CHARS), wanted = plain(quote);
  if (wanted.length < LEAST) return null;
  const named = pages.find(p => p.n === item.page), found = named && named.text.includes(wanted) ? named : pages.find(p => p.text.includes(wanted));
  return found ? { page: found.n, quote } : null;
}

// Items with a confirmed source are kept and the rest dropped. If none can be confirmed, all are kept and marked unverified,
// so that an upload never ends with nothing to study.
export function withSources(items, pages, more) {
  const read = pages.filter(p => p.text).map(p => ({ n: p.n, text: plain(p.text) }));
  const rows = (items || []).map(({ page, quote, ...item }) => ({ item, src: sourceOf({ page, quote }, read) })), found = rows.filter(r => r.src);
  return found.length ? found.map(({ item, src }) => ({ ...item, src: { ...more, ...src } })) : rows.map(({ item }) => ({ ...item, src: { ...more, status: "unverified" } }));
}
