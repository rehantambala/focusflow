import { useEffect, useRef, useState } from "react";
export function useAsync(fn, deps) {
  const [s, set] = useState({ loading: true }), [again, setAgain] = useState(0);
  useEffect(() => { let live = true; set({ loading: true }); fn().then(data => live && set({ data }), e => live && set({ error: e.message })); return () => { live = false; }; }, [...deps, again]);
  return { ...s, retry: () => setAgain(n => n + 1) };
}
// Moves keyboard and screen-reader focus to the new step's heading, so a change of step is announced.
export function useStepFocus(key) { const ref = useRef(); useEffect(() => { ref.current?.focus({ preventScroll: true }); }, [key]); return ref; }
// True when motion should be removed: the system asks for it, or the learner chose it in Settings (Motion on overrides the system).
export function useStill() {
  const read = () => { const c = localStorage.getItem("ff.motion"); return c === "reduce" || (c !== "on" && matchMedia("(prefers-reduced-motion: reduce)").matches); };
  const [still, set] = useState(read);
  useEffect(() => { const m = matchMedia("(prefers-reduced-motion: reduce)"), h = () => set(read()); m.addEventListener("change", h); return () => m.removeEventListener("change", h); }, []);
  return still;
}
// A screen can ask the frame for a different ground (for example Practice results on crimson). It is reset when the screen leaves.
import { createContext, useContext, useLayoutEffect } from "react";
export const GroundCtx = createContext(() => {});
export function useGround(g) { const set = useContext(GroundCtx); useLayoutEffect(() => { set(g || null); return () => set(null); }, [g]); }
