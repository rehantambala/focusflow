// Files the cards of older uploads under the syllabus, one upload at a time. One run at a time: a change made during a run starts another pass.
import { api } from "./api.js";

let state = { running: false, done: 0, total: 0, filed: null, of: 0, failed: 0, exhausted: false, error: "" }, run = null, again = false; const subs = new Set();
const emit = next => { state = { ...state, ...next }; subs.forEach(f => f(state)); };
export function subscribe(f) { subs.add(f); f(state); return () => subs.delete(f); }
// One attempt for each upload. A failed one is counted and the run goes on; only a 429 or a used-up allowance ends it.
async function pass(sum) {
  const decks = (await api("/decks")).filter(d => d.status === "ready");
  emit({ done: 0, total: decks.length });
  for (const d of decks) {
    try { const x = await api(`/decks/${d._id}/refile`, { method: "POST" }); sum.filed += x.filed; sum.of += x.filed + x.unfiled; sum.exhausted = !!x.exhausted; }
    catch (e) { if (e.status === 429) throw e; if (e.status !== 404) sum.failed++; } // 404: deleted meanwhile
    if (sum.exhausted) return;
    emit({ done: state.done + 1 });
  }
}
// Resolves to the number of cards filed. A failure is kept in the state, where the button shows it.
export function refileAll() {
  if (run) { again = true; return run; }
  emit({ running: true, filed: null, of: 0, failed: 0, exhausted: false, error: "" });
  run = (async () => { let filed = 0, sum;
    try { do { again = false; sum = { filed: 0, of: 0, failed: 0, exhausted: false }; await pass(sum); filed += sum.filed; } while (again && !sum.exhausted); emit(sum); }
    catch (e) { filed += sum.filed; emit({ ...sum, error: e.message }); }
    run = null; emit({ running: false }); return filed; })();
  return run;
}
