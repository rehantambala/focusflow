// A mock test in progress, kept on this device until it is submitted or discarded. The store is a parameter so that this runs under plain Node.
// The draft holds the paper (`qs`), the answers so far (`log`), the position (`i`) and the seconds spent (`elapsed`).
export const DRAFT_KEY = "ff.test";

export function readDraft(store) {
  try {
    const d = JSON.parse(store.getItem(DRAFT_KEY));
    if (!d || !Array.isArray(d.qs) || !Array.isArray(d.log) || !d.attempt || !Number.isInteger(d.i) || d.i < 0 || d.i > d.qs.length) return null;
    return { ...d, log: d.log.slice(0, d.i + 1), elapsed: Number.isFinite(d.elapsed) && d.elapsed > 0 ? Math.floor(d.elapsed) : 0 }; // the log is one longer than the position while an answer is on screen and not yet continued from
  } catch { return null; }
}

// Saving the same state twice writes the same text, so a repeated save changes nothing. Returns false if the device could not keep it.
export function writeDraft(store, { attempt, qs, i, log, elapsed = 0 }) {
  try { store.setItem(DRAFT_KEY, JSON.stringify({ attempt, qs, i, log, elapsed: Math.max(0, Math.floor(elapsed)) })); return true; } catch { return false; }
}
export const discardDraft = store => { try { store.removeItem(DRAFT_KEY); } catch { /* nothing to remove */ } };

export const clock = seconds => { const s = Math.max(0, Math.floor(seconds)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
// What the Practice page says about a paper waiting to be finished.
export const resumeLine = d => `Question ${Math.min(d.i + 1, d.qs.length)} of ${d.qs.length}, ${d.log.length === 1 ? "1 answer" : `${d.log.length} answers`} kept, ${clock(d.elapsed)} spent. Kept on this device.`;
// True when the last answer was given but the learner had not yet moved on from its explanation.
export const answerPending = d => d.log.length > d.i && d.i < d.qs.length;
