// Movement between pages, drawn by the browser's View Transitions API. The old page fades out and the new one fades in. Going into something
// started from a main page (a length choice, a test, a session) also moves them 16 px to the left, and coming out moves them to the right.
// The header and the phone's tab bar are named in style.css, so they stay where they are. Where the API is missing the new page fades in on its own.
import { flushSync } from "react-dom"; import { EASE } from "../theme/motion.js";

// How deep a page is. The main pages are all at 0, so moving among them has no direction, whatever their order in the navigation.
const DEPTH = { length: 1, test: 1, session: 2 };
const level = r => DEPTH[r] ?? 0;
export function direction(from, to) { const d = level(to) - level(from); return d > 0 ? "forward" : d < 0 ? "back" : "swap"; }

// True when motion should be removed: the system asks for it, or the learner chose it in Settings (Motion on overrides the system).
export function isStill() {
  try { const c = localStorage.getItem("ff.motion"); return c === "reduce" || (c !== "on" && matchMedia("(prefers-reduced-motion: reduce)").matches); } catch { return false; }
}

let latest = 0;
// Each page has its own ground. The new one is put behind both pictures (--nav-ground), so that nothing pale shows through while they fade.
function showGround(root) { const page = document.querySelector(".app,.land"); if (page) root.style.setProperty("--nav-ground", getComputedStyle(page).backgroundColor); }
// Runs `update` (a state change) with the movement for `dir`: forward, back or swap. `update` is applied synchronously inside the transition,
// so the new picture is the finished page. `settled` marks the new page (html[data-settled] in style.css) as one that arrives without its own
// entrance; the mark stays until the next change, because a page may still be loading its content. The result is the transition, or undefined where there is none.
export function transition(update, dir = "swap", settled = false) {
  const root = document.documentElement, still = isStill(), apply = () => { if (settled) root.dataset.settled = "1"; else delete root.dataset.settled; flushSync(update); };
  if (typeof document.startViewTransition !== "function" || document.visibilityState === "hidden") { apply(); if (!still) fadeIn(); return undefined; }
  const id = ++latest; root.dataset.nav = still ? "still" : dir;
  const t = document.startViewTransition(() => { apply(); showGround(root); }), clear = () => { if (latest === id) { delete root.dataset.nav; root.style.removeProperty("--nav-ground"); } };
  t.ready.catch(() => {}); t.updateCallbackDone.catch(() => {}); t.finished.then(clear, clear);
  return t;
}
// The fallback for browsers without View Transitions: the main area fades in. The time is --d-base (nav.test.js keeps the two in step).
function fadeIn() { document.querySelector("main")?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: EASE.out }); }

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
  const dir = direction(from, to);
  transition(() => { apply(); scrollTo_(y); document.getElementById("main")?.focus({ preventScroll: true }); }, dir, dir === "swap" && level(to) === 0);
}
