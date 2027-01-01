// The time of a mock test, as the server gives it. The browser is told the seconds left and counts them on a clock that the settings of the device cannot move;
// it asks again when the page is shown, when the connection returns, and when the two clocks of the device no longer agree (a changed clock, or a sleep).
import { useEffect, useRef, useState } from "react";
import { api } from "./api.js"; import { answered, kindOf } from "./session.js"; import { MARGIN, WARN_AT, leftAt } from "./papertime.js";

const startOf = (attempt, qs) => api("/test/start", { method: "POST", json: { attempt, questions: qs.map(q => ({ deck: q.deck, i: q.i })) } });
export { startOf };
// A question left blank is sent as one that was not attempted: -1 is no option, and it belongs to no topic total.
export const givenIn = log => log.filter(x => x && answered({ type: x.type }, x.chosen));
export const sentAnswers = (qs, log) => { const given = givenIn(log); return qs.map((x, k) => { const a = log[k]; return a && given.includes(a) ? { ...a, chosen: a.type === "nat" ? Number(a.chosen) : a.chosen } : { topic: x.topic, level: 0, right: false, deck: x.deck, i: x.i, chosen: kindOf(x) === "mcq" ? -1 : null, type: kindOf(x), kind: "mixed" }; }); };

export function usePaperTime({ attempt, qs, time, warned, onWarn, onEnd }) {
  const timed = time.left !== null, base = useRef(null), said = useRef(!!warned || time.minutes * 60 <= WARN_AT), done = useRef(false), act = useRef(); act.current = { onWarn, onEnd };
  if (!base.current) base.current = { left: time.left, mono: performance.now(), wall: Date.now() };
  const now = () => leftAt(base.current, performance.now()), [left, setLeft] = useState(now);
  useEffect(() => {
    if (!timed) return; let live = true, asking = false;
    const tick = () => { if (done.current) return; const s = now(); setLeft(s); if (s <= 0) { done.current = true; act.current.onEnd(); } else if (s <= WARN_AT && !said.current) { said.current = true; act.current.onWarn(); } };
    const ask = async () => { if (asking || done.current) return; asking = true; try { const t = await startOf(attempt, qs); if (live && Number.isFinite(t?.left)) { base.current = { left: t.left, mono: performance.now(), wall: Date.now() }; tick(); } } catch { /* the count goes on from the last answer */ } finally { asking = false; } };
    const shown = () => document.visibilityState === "visible" && ask();
    const id = setInterval(() => { const b = base.current, apart = Date.now() - b.wall - (performance.now() - b.mono); if (Math.abs(apart) > MARGIN) { b.wall += apart; ask(); } tick(); }, 1000);
    tick(); document.addEventListener("visibilitychange", shown); addEventListener("online", ask);
    return () => { live = false; clearInterval(id); document.removeEventListener("visibilitychange", shown); removeEventListener("online", ask); };
  }, []);
  return { timed, left, stop: () => { done.current = true; } };
}
// The answers so far are kept by the server too, a moment after each change, so that a paper sent in late still has those given in time.
export function useKept(on, attempt, qs, log) {
  useEffect(() => { if (!on) return; let id; const put = () => api("/test/answers", { method: "PUT", json: { attempt, answers: sentAnswers(qs, log) } }).catch(e => { if (!e.status) id = setTimeout(put, 10_000); });
    id = setTimeout(put, 800); return () => clearTimeout(id); }, [on, log]);
}
