// Files the cards of older uploads under the syllabus, one upload at a time. One run at a time: a change made during a run starts another pass.
import { api } from "./api.js";

let state = { running: false, done: 0, total: 0, filed: null, error: "" }, run = null, again = false; const subs = new Set();
const emit = next => { state = { ...state, ...next }; subs.forEach(f => f(state)); };
export function subscribe(f) { subs.add(f); f(state); return () => subs.delete(f); }
async function pass() {
  const decks = (await api("/decks")).filter(d => d.status === "ready"); let filed = 0;
  emit({ done: 0, total: decks.length });
  for (const d of decks) {
    try { filed += (await api(`/decks/${d._id}/refile`, { method: "POST" })).filed; } catch (e) { if (e.status !== 404) throw e; } // deleted meanwhile
    emit({ done: state.done + 1 });
  }
  return filed;
}
// Resolves to the number of cards filed. A failure is kept in the state, where the button shows it.
export function refileAll() {
  if (run) { again = true; return run; }
  emit({ running: true, filed: null, error: "" });
  run = (async () => { let filed = 0;
    try { do { again = false; filed += await pass(); } while (again); emit({ filed }); } catch (e) { emit({ error: e.message }); }
    run = null; emit({ running: false }); return filed; })();
  return run;
}
