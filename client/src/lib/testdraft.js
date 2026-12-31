// A mock test in progress, kept on this device until it is submitted or discarded. The store is a parameter so that this runs under plain Node.
// The draft holds the paper (`qs`), the answers (`log`: one place for each question, null while it is blank), the questions to return to (`later`), the position (`i`) the seconds spent (`elapsed`),
// whether the paper has a time limit (`timed`; the time itself is kept by the server) and whether its one warning has been given (`warned`).
import { t, tn } from "./i18n.js";
export const DRAFT_KEY = "ff.test";

export function readDraft(store) {
  try {
    const d = JSON.parse(store.getItem(DRAFT_KEY));
    if (!d || !Array.isArray(d.qs) || !Array.isArray(d.log) || !d.attempt || !Number.isInteger(d.i) || d.i < 0 || d.i > d.qs.length) return null;
    // An answer stands only at the place of the question it was given to, so a draft that does not fit its paper is not trusted.
    const log = d.qs.map((q, k) => { const a = d.log[k]; return a && a.deck === q.deck && a.i === q.i ? a : null; }), later = (Array.isArray(d.later) ? d.later : []).filter(k => Number.isInteger(k) && k >= 0 && k < d.qs.length);
    return { ...d, i: Math.min(d.i, Math.max(0, d.qs.length - 1)), log, later, elapsed: Number.isFinite(d.elapsed) && d.elapsed > 0 ? Math.floor(d.elapsed) : 0 };
  } catch { return null; }
}

// Saving the same state twice writes the same text, so a repeated save changes nothing. Returns false if the device could not keep it.
export function writeDraft(store, { attempt, qs, i, log, later = [], elapsed = 0, timed, warned }) {
  try { store.setItem(DRAFT_KEY, JSON.stringify({ attempt, qs, i, log, later, elapsed: Math.max(0, Math.floor(elapsed)), ...(timed && { timed }), ...(warned && { warned }) })); return true; } catch { return false; }
}
export const discardDraft = store => { try { store.removeItem(DRAFT_KEY); } catch { /* nothing to remove */ } };

export const answers = d => d.log.filter(Boolean);
export const clock = seconds => { const s = Math.max(0, Math.floor(seconds)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
// What the Practice page says about a paper waiting to be finished.
export const resumeLine = d => t("Question {v1} of {length}, {answers} kept, {time} spent. Kept on this device.", { v1: Math.min(d.i + 1, d.qs.length), length: d.qs.length, answers: tn(answers(d).length, "{n} answer", "{n} answers"), time: clock(d.elapsed) });
