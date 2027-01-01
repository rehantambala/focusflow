// Which questions a mock test holds, in what order their options stand, and why each was chosen. No database, clock or model: the caller gives the numbers and the chance.
import { interleaveTopics } from "./order.js"; import { kindsOf } from "./exams.js";

export const PAPER_SIZE = 10;
const typeOf = m => m.type || "mcq", key = s => String(s ?? "").trim().toLowerCase(), nameOf = m => `${m.deck}:${m.i}`;
export function shuffled(list, rand = Math.random) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// How many of n questions are of each kind, in the proportion the exam sets. Null where the exam sets no proportion.
export function kindShares(exam, n) {
  const { counts } = kindsOf(exam), all = counts && Object.values(counts).reduce((s, x) => s + x, 0); if (!all) return null;
  const rows = Object.entries(counts).map(([k, c]) => ({ k, n: Math.floor(n * c / all), rest: (n * c / all) % 1 })); let left = n - rows.reduce((s, x) => s + x.n, 0);
  for (const x of [...rows].sort((a, b) => b.rest - a.rest)) if (left > 0) { x.n++; left--; }
  return Object.fromEntries(rows.map(x => [x.k, x.n]));
}
// pool: [{ deck, i, topic, type, seenAt }]. weak: the names of the learner's weak topics. recent: the questions of the paper before this one, which come last.
// First up to half from weak topics, then questions not seen, then those seen longest ago. A kind the exam does not set is used only when the others run out.
export function choosePaper({ pool, exam, weak = [], recent = new Set(), size = PAPER_SIZE, rand = Math.random }) {
  const n = Math.min(size, pool.length), low = new Set(weak.map(key)), again = m => recent.has(nameOf(m)), seen = m => (m.seenAt ? +new Date(m.seenAt) : 0);
  const all = shuffled(pool, rand).sort((a, b) => seen(a) - seen(b)), mixed = list => interleaveTopics(list, m => key(m.topic)), fresh = all.filter(m => !again(m));
  const need = kindShares(exam, n), { kinds } = kindsOf(exam), out = [], taken = new Set(), have = k => out.filter(x => typeOf(x.m) === k).length;
  const take = (list, why, fits, most = n) => { let got = 0; for (const m of list) { if (out.length >= n || got >= most) return; if (taken.has(nameOf(m)) || !fits(typeOf(m))) continue; taken.add(nameOf(m)); got++; out.push({ m, why: why || (m.seenAt ? "oldest" : "unseen") }); } };
  const within = k => (need ? have(k) < (need[k] || 0) : kinds.includes(k));
  take(mixed(fresh.filter(m => low.has(key(m.topic)))), "weak", within, Math.floor(n / 2));
  const rest = [mixed(fresh.filter(m => !m.seenAt)), mixed(fresh.filter(m => m.seenAt)), mixed(all.filter(again))];
  for (const fits of [within, k => kinds.includes(k), () => true]) for (const list of rest) take(list, "", fits);
  return interleaveTopics(out, x => key(x.m.topic)).map(({ m, why }) => ({ deck: m.deck, i: m.i, topic: m.topic, type: typeOf(m), why }));
}

// Options that name one another, or a text that names them by letter or place, would be false in another order, so these questions keep theirs.
const BY_PLACE = [/\b(?:options?|choices?|answers?)\s*\(?(?:[a-e]|[1-5])\)?(?!\w)/i, /(?:^|\s)\(?[A-Ea-e]\)(?=[\s.,;:]|$)/, /\b[A-E]\s*(?:and|or|&|,)\s*[A-E]\b/, /\b(?:first|second|third|fourth|last)\s+(?:option|choice|answer|one)\b/i, /विकल्प|ఎంపిక|ఆప్షన్/],
  TOGETHER = [/\b(?:all|none|both|neither|any|either)\s+(?:\w+\s+)?of\s+(?:the|these|those|them|above)\b/i, /\b(?:above|below|preceding|previous|following)\b/i, /^\s*(?:both|all|none|neither)\b/i, /उपर्युक्त|उपरोक्त|इनमें|సమీప|పైవన్నీ|పైవి|పైన|ఇవేవీ/];
export const keepsOrder = m => !["mcq", "msq"].includes(typeOf(m)) || !Array.isArray(m.options) || m.options.length < 2 || m.options.some(o => TOGETHER.some(r => r.test(String(o))))
  || [m.q, m.explanation, ...m.options, ...(m.approaches || []).flatMap(a => [a?.label, a?.summary])].some(s => BY_PLACE.some(r => r.test(String(s ?? ""))));
// order[place on the page] = place in the stored question. avoid: the order of the last paper that held this question, so that it is never the same twice running.
export function optionOrder(m, avoid, rand = Math.random) {
  if (keepsOrder(m)) return null; const plain = m.options.map((_, k) => k), last = String(avoid?.length === plain.length ? avoid : plain);
  for (let k = 0; k < 20; k++) { const o = shuffled(plain, rand); if (String(o) !== last) return o; }
  return [...plain.slice(1), 0];
}
const each = (v, f) => (Array.isArray(v) ? v.map(f).sort((a, b) => a - b) : f(v));
const inside = (order, v) => Number.isInteger(v) && v >= 0 && v < order.length;
// An answer given on the page, as a place in the stored question, and the reverse. A blank, a number and a question without an order are left as they are.
export const toStored = (order, v) => (order ? each(v, x => (inside(order, x) ? order[x] : x)) : v);
export const toPage = (order, v) => (order ? each(v, x => (inside(order, x) ? order.indexOf(x) : x)) : v);
export const onPage = (m, order) => (order ? { ...m, options: order.map(k => m.options[k]), answer: toPage(order, m.answer) } : m);
