// Movement between pages: one stroke of the highlighter covers the page, the page changes under it, and the stroke leaves by the other end.
import { flushSync } from "react-dom";

// True when motion should be removed: the system asks for it, or the learner chose it in Settings (Motion on overrides the system).
export function isStill() {
  try { const c = localStorage.getItem("ff.motion"); return c === "reduce" || (c !== "on" && matchMedia("(prefers-reduced-motion: reduce)").matches); } catch { return false; }
}

export const HALF = 560; // ms to cover the page, and again to leave it: the time in style.css (nav.test.js keeps the two in step)
let phase = "", waiting = [];
// Applies `update` (a state change) under the stroke. What is asked for while the page is being covered joins the same change; what is asked for while the stroke
// leaves is applied at once. With motion reduced, or in a hidden tab, there is no stroke.
export function transition(update) {
  if (phase === "cover") { waiting.push(update); return; }
  const w = document.querySelector(".wipe");
  if (phase || !w || isStill() || document.visibilityState === "hidden") { flushSync(update); return; }
  phase = "cover"; waiting = [update]; w.dataset.run = phase;
  setTimeout(() => {
    const all = waiting; waiting = []; phase = "leave"; w.dataset.run = phase;
    setTimeout(() => { phase = ""; delete w.dataset.run; }, HALF);
    for (const f of all) flushSync(f);
  }, HALF);
}

// ---- Where each history entry was scrolled to, so Back returns to the same place ----
let cur = Number.isInteger(history.state?.ff) ? history.state.ff : 0; const seen = new Map();
export const stamp = () => { cur = Number.isInteger(history.state?.ff) ? history.state.ff : cur; history.replaceState({ ...(history.state || {}), ff: cur }, ""); };
const setManual = on => { try { history.scrollRestoration = on ? "manual" : "auto"; } catch { /* not supported */ } };
export const manualScroll = setManual;
// The page scrolls smoothly for its own links (style.css), so a restored position has to ask for no animation.
const jumpTo = y => scrollTo({ top: y, left: 0, behavior: "instant" });
function scrollTo_(y) {
  jumpTo(y); if (y <= 0) return;
  // The page may still be loading its content: try again for a moment, unless the person starts scrolling.
  let n = 0, stop = false; const off = () => { stop = true; for (const e of ["wheel", "touchstart", "keydown"]) removeEventListener(e, off); };
  for (const e of ["wheel", "touchstart", "keydown"]) addEventListener(e, off, { passive: true });
  const tick = () => { if (stop) return; if (document.documentElement.scrollHeight - innerHeight >= y - 1 || ++n > 40) { jumpTo(y); off(); } else requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

// Called by the shell when the address changes from one page to another. `apply` switches the page.
// A link to a part of the same page: the browser has scrolled there before the address changes, so the place is noted when the link is pressed.
export const leaving = () => { seen.set(cur, scrollY); };
// own: the page moves between its own sections too (the public pages). section: gives the part that the address names, for a page opened at it.
export function pageChanged(from, to, apply, { own, section } = {}) {
  const state = history.state?.ff, traversal = Number.isInteger(state);
  if (phase !== "cover" && !(own && from === to && !traversal)) seen.set(cur, scrollY); // while the stroke covers the page, the page under it is still the one before last
  if (traversal) cur = state; else { cur += 1; history.replaceState({ ...(history.state || {}), ff: cur }, ""); }
  const y = traversal ? seen.get(cur) ?? 0 : 0;
  if (from === to) { apply(); if (own && traversal) jumpTo(y); return; }
  transition(() => { apply(); const at = traversal ? null : section?.();
    if (at) { at.scrollIntoView({ block: "start", behavior: "instant" }); at.focus({ preventScroll: true }); return; }
    scrollTo_(y); document.getElementById("main")?.focus({ preventScroll: true }); });
}
