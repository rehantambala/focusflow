// What the Analyst and the Planner propose after a mock test, judged and applied in code. Pure: no clock, file, database or model.
// They name weak topics and put them in an order for seven days. Every figure, minute, free day and date stays the app's own (planner.js).
import { addDays } from "./planday.js";
export const FOUND_MAX = 5, ORDER_MAX = 7, WHY_WORDS = 25, AHEAD = 7;
const key = s => String(s ?? "").trim().toLowerCase(), study = t => t.kind !== "test";
const same = (t, w) => (!!t.topicId && key(t.topicId) === key(w.id)) || key(t.topic) === key(w.topic);
// The days an order may change: in the next seven, with study on them, not finished and not changed by the learner.
export const openDays = (days, today) => days.filter(d => d.date >= today && d.date < addDays(today, AHEAD) && !d.rest && !d.status && !d.note && (d.tasks || []).some(study));
export const placesOn = day => day.tasks.filter(study).length;

const reasonOf = v => { const s = typeof v === "string" ? v.trim() : ""; return s && s.length <= 400 && s.split(/\s+/).length <= WHY_WORDS ? s : null; };
const rowsOf = (v, most) => (Array.isArray(v) && v.length > 0 && v.length <= most && v.every(x => x && typeof x === "object" && typeof x.id === "string") ? v : null);
// The proposal with the topics' own names, or null if any part of it is not allowed. Nothing of a wrong proposal is used.
// topics: [{ ref, id, topic }], as they were sent. days: the open days, as they were sent.
export function readProposal(out, topics, days) {
  const known = new Map(topics.map(t => [t.ref, t])), room = new Map(days.map(d => [d.date, placesOn(d)])), named = new Set(), placed = new Set();
  const weak = rowsOf(out?.found, FOUND_MAX), turns = rowsOf(out?.order, ORDER_MAX); if (!weak || !turns) return null;
  const found = [], order = [];
  for (const x of weak) { const t = known.get(x.id), reason = reasonOf(x.reason); if (!t || !reason || named.has(x.id)) return null; named.add(x.id); found.push({ id: t.id, topic: t.topic, reason }); }
  for (const x of turns) { const t = known.get(x.id), reason = reasonOf(x.reason), one = `${x.date} ${x.id}`; if (!named.has(x.id) || !room.get(x.date) || !reason || placed.has(one)) return null;
    placed.add(one); room.set(x.date, room.get(x.date) - 1); order.push({ id: t.id, topic: t.topic, date: x.date, reason }); }
  return { found, order: order.map((x, i) => [x, i]).sort(([a, i], [b, j]) => a.date.localeCompare(b.date) || i - j).map(([x]) => x) };
}
// The days with the order in them. A topic changes places with one of another open day, so each day keeps its minutes and its mixed test.
export function applyOrder(days, order, today) {
  const out = structuredClone(days), open = openDays(out, today), on = date => order.filter(w => w.date === date), wanted = (d, t) => on(d.date).some(w => same(t, w));
  const who = ({ topicId, topic, reason, kind, by }) => ({ topicId, topic, reason, kind, by }), put = (slot, x, day) => { const { kind } = slot; Object.assign(slot, x, { kind: day.phase === "light" ? kind : x.kind }); if (!x.by) delete slot.by; };
  for (const day of open) for (const w of on(day.date)) {
    let slot = day.tasks.find(t => study(t) && same(t, w));
    if (!slot) {
      slot = day.tasks.findLast(t => study(t) && !wanted(day, t)); if (!slot) continue;
      const from = open.findLast(d => d !== day && !on(d.date).some(x => same(w, x)) && d.tasks.some(t => study(t) && same(t, w))), other = from?.tasks.find(t => study(t) && same(t, w)), mine = who(slot);
      put(slot, other ? who(other) : { topicId: w.id, topic: w.topic, kind: "cards" }, day); if (other) put(other, mine, from);
    }
    slot.by = "planner"; slot.reason = w.reason;
  }
  for (const day of open) { // the ordered topics first, as they were ordered; one task for each topic; the mixed test last
    const place = t => { const i = on(day.date).findIndex(w => t.by && same(t, w)); return !study(t) ? 99 : i < 0 ? 50 : i; }, by = new Map();
    for (const t of day.tasks.map((t, i) => [t, i]).sort(([a, i], [b, j]) => place(a) - place(b) || i - j).map(([t]) => t)) { const k = study(t) ? key(t.topicId || t.topic) : "test", had = by.get(k); if (had) had.minutes += t.minutes; else by.set(k, t); }
    day.tasks = [...by.values()];
  }
  return out;
}
