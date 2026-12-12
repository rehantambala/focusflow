// Movement between pages. Going forward, the new page slides in from the right over the old one, which drifts left and dims.
// Going back, the page you are leaving slides away to the right and the earlier page settles into place from the left.
// The browser's View Transitions API draws it from pictures of the whole screen, so the colour of each page, the header and the
// tab bar all move together and the scroll position never matters. Where that API is missing the new page slides in on its own.
import { flushSync } from "react-dom";

// Left to right in the order of the navigation. A page further right than the one you are on is "forward".
const RANK = { today: 0, plan: 1, progress: 2, materials: 3, learn: 4, practice: 5, rooms: 6, settings: 7, help: 8 };
// Pages that belong to something started from a main page. Going in is forward and coming out is back.
const DEPTH = { length: 1, test: 1, session: 2 };
const level = r => DEPTH[r] ?? 0, rank = r => RANK[r] ?? 0;
export function direction(from, to) {
  if (level(from) !== level(to)) return level(to) > level(from) ? "forward" : "back";
  return rank(to) >= rank(from) ? "forward" : "back";
}

// True when motion should be removed: the system asks for it, or the learner chose it in Settings (Motion on overrides the system).
export function isStill() {
  try { const c = localStorage.getItem("ff.motion"); return c === "reduce" || (c !== "on" && matchMedia("(prefers-reduced-motion: reduce)").matches); } catch { return false; }
}

let latest = 0;
// Runs `update` (a state change) with the movement for `dir`. `update` is applied synchronously inside the transition, so the new
// picture is the finished page. The result is the transition, or undefined where there is none.
export function transition(update, dir = "forward") {
  const root = document.documentElement, still = isStill(), apply = () => flushSync(update);
  if (typeof document.startViewTransition !== "function" || document.visibilityState === "hidden") { apply(); if (!still) slideIn(dir); return undefined; }
  const id = ++latest; root.dataset.nav = still ? "still" : dir;
  const t = document.startViewTransition(apply), clear = () => { if (latest === id) delete root.dataset.nav; };
  t.ready.catch(() => {}); t.updateCallbackDone.catch(() => {}); t.finished.then(clear, clear);
  return t;
}
// The fallback for browsers without View Transitions: the main area eases in from the side it would have come from.
function slideIn(dir) {
  const el = document.querySelector("main"); if (!el || !el.animate) return;
  const x = (dir === "back" ? -1 : 1) * Math.min(160, Math.max(48, innerWidth * .08));
  el.animate([{ opacity: 0, transform: `translateX(${x}px)` }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.7,.2,1)" });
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
export function pageChanged(from, to, apply) {
  const state = history.state?.ff, traversal = Number.isInteger(state);
  seen.set(cur, scrollY);
  if (traversal) cur = state; else { cur += 1; history.replaceState({ ...(history.state || {}), ff: cur }, ""); }
  const y = traversal ? seen.get(cur) ?? 0 : 0;
  if (from === to) { apply(); return; }
  transition(() => { apply(); scrollTo_(y); document.getElementById("main")?.focus({ preventScroll: true }); }, direction(from, to));
}
