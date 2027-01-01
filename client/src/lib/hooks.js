import { useEffect, useRef, useState } from "react";
export function useAsync(fn, deps) {
  const [s, set] = useState({ loading: true }), [again, setAgain] = useState(0);
  useEffect(() => { let live = true; set({ loading: true }); fn().then(data => live && set({ data }), e => live && set({ error: e.message })); return () => { live = false; }; }, [...deps, again]);
  return { ...s, retry: () => setAgain(n => n + 1) };
}
// Moves keyboard and screen-reader focus to the new step's heading, so a change of step is announced.
export function useStepFocus(key) { const ref = useRef(); useEffect(() => { ref.current?.focus({ preventScroll: true }); belowBar(ref.current); }, [key]); return ref; }
// Brings a part that lies above the page, or under the menu bar, back below the bar (the distance is scroll-padding in style.css). One that is already below it does not move.
export function belowBar(el) { const bar = document.querySelector(".nbar"); if (el && bar && el.getBoundingClientRect().top < bar.getBoundingClientRect().bottom) el.scrollIntoView({ block: "start", behavior: "instant" }); }
// The heading of a new page takes the focus that nav.js leaves on the page, also when it arrives after the page has loaded its content. Focus that is somewhere else stays there.
export function usePageHead(own) { const ref = useRef(); useEffect(() => { const el = (own || ref).current; if (document.activeElement?.id === "main") el?.focus({ preventScroll: true }); }, []); return own || ref; }
// A screen can ask the frame for a different ground (for example Practice results on slate). It is reset when the screen leaves.
import { createContext, useContext, useLayoutEffect } from "react";
// A screen can also give the bar its main action: { label, href } or { label, onClick }. Without one the bar leads to Today.
export const ActionCtx = createContext(() => {});
export function useMainAction(a) { const set = useContext(ActionCtx); useLayoutEffect(() => { set(a || null); return () => set(null); }, [a?.label, a?.href, a?.onClick]); }
export const GroundCtx = createContext(() => {});
export function useGround(g) { const set = useContext(GroundCtx); useLayoutEffect(() => { set(g || null); return () => set(null); }, [g]); }
