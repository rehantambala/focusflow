// One place for the interface's motion. Durations and easings are mirrored in style.css as custom properties (--d-*, --e-*), so a rule in CSS
// and a call here agree. Everything here is removed in one step when motion is reduced (isStill: the system setting, or the choice in Settings).
// Only transform, opacity, clip-path and small filters are animated, so no layout is recalculated while something moves.
import { isStill } from "./nav.js"; import { buildSky } from "./sky.js"; import { GROUNDS, PALETTE } from "./tokens.js";

// Milliseconds. Feedback to a touch or key stays under 200; an entrance never runs past 700.
export const DUR = { tap: 120, fast: 180, base: 280, slow: 480, max: 700 };
export const EASE = { out: "cubic-bezier(.2,.7,.2,1)", inOut: "cubic-bezier(.65,0,.35,1)", spring: "cubic-bezier(.34,1.56,.64,1)", nav: "cubic-bezier(.32,.72,0,1)" };
export const STEP = 55, STAGGER_CAP = 440; // the gap between neighbours, and the longest a list may wait for its last member

// Delay for item i of n. Long lists do not wait longer than STAGGER_CAP, so the last row is never kept waiting.
export function delayFor(i, n, step = STEP, cap = STAGGER_CAP) {
  if (!(n > 1) || !(i > 0)) return 0;
  return Math.round(Math.min(i * step, cap, (cap * i) / (n - 1)));
}
export const delays = (n, step = STEP, cap = STAGGER_CAP) => Array.from({ length: Math.max(0, n | 0) }, (_, i) => delayFor(i, n, step, cap));

// Gives each child of `parent` a --d delay (ms). The CSS in style.css reads it as the animation-delay.
export function stagger(parent, step = STEP, cap = STAGGER_CAP) {
  if (!parent) return;
  const kids = [...parent.children];
  kids.forEach((k, i) => k.style.setProperty("--d", delayFor(i, kids.length, step, cap) + "ms"));
}

// Sets html.fx while motion is allowed. Rules that hide something until it is revealed are written under html.fx, so with motion removed
// (or no script) nothing is ever left hidden.
export function syncFx() {
  const on = !isStill(); document.documentElement.classList.toggle("fx", on); return on;
}

// Marks each match of `sel` inside `root` as in view when it first scrolls into view (data-rv="in"). Returns a function that stops watching.
// A fallback timer shows everything after `giveUp` ms, so a stalled observer can never leave content invisible.
export function reveal(root = document, sel = "[data-rv]", { margin = "0px 0px -8% 0px", giveUp = 1600 } = {}) {
  const els = [...root.querySelectorAll(sel)].filter(e => e.dataset.rv !== "in");
  if (!els.length) return () => {};
  const show = e => { e.dataset.rv = "in"; };
  if (isStill() || typeof IntersectionObserver !== "function") { els.forEach(show); return () => {}; }
  const io = new IntersectionObserver(list => list.forEach(x => { if (x.isIntersecting) { show(x.target); io.unobserve(x.target); } }), { rootMargin: margin, threshold: 0.01 });
  els.forEach(e => io.observe(e));
  const t = setTimeout(() => { els.forEach(show); io.disconnect(); }, giveUp);
  return () => { clearTimeout(t); io.disconnect(); };
}

// A number that counts up to `to`. Digits are tabular, so the width does not change while it runs. With motion removed the final value is set at once.
export const ease = t => 1 - Math.pow(1 - t, 3);
export function countUp(el, to, { ms = DUR.slow, format = n => String(Math.round(n)), from = 0 } = {}) {
  const end = Number(to); if (!el) return () => {};
  if (!Number.isFinite(end) || isStill() || typeof requestAnimationFrame !== "function" || from === end) { el.textContent = format(Number.isFinite(end) ? end : 0); return () => {}; }
  let raf = 0, t0 = 0, stopped = false;
  const tick = now => { if (stopped) return; t0 ||= now; const p = Math.min(1, (now - t0) / ms); el.textContent = format(from + (end - from) * ease(p)); if (p < 1) raf = requestAnimationFrame(tick); };
  el.textContent = format(from); raf = requestAnimationFrame(tick);
  return () => { stopped = true; cancelAnimationFrame(raf); el.textContent = format(end); };
}

// A short flash on an element (the target of a link inside the page). It is skipped when motion is removed.
export function flash(el, ms = 900) {
  if (!el || isStill() || !el.animate) return;
  el.animate([{ backgroundColor: "var(--hl)", color: "var(--on-hl)" }, { backgroundColor: "transparent", color: "inherit" }], { duration: ms, easing: EASE.out });
}

// The change between day and evening. Where View Transitions exist, the new colours are revealed as a circle growing from `origin` ({x, y} in
// pixels; the centre of the screen when there is none) while the sky (sky.js) plays above. The clock's own change is slower and cross-fades instead.
// Without View Transitions the old ground colour fades away. With motion reduced the change is immediate, with a 150 ms fade. In a hidden tab, or
// during a page change, it is simply applied. `update` is applied exactly once in every case.
export function circleRadius(x, y, w, h) { return Math.hypot(Math.max(x, w - x), Math.max(y, h - y)); }
export function themeTransition(update, origin, { evening = true, auto = false } = {}) {
  const root = document.documentElement;
  if (document.visibilityState === "hidden" || root.dataset.nav) { update(); return undefined; }
  if (isStill()) { update(); document.body?.animate?.([{ opacity: .4 }, { opacity: 1 }], { duration: 150, easing: "linear" }); return undefined; }
  const native = typeof document.startViewTransition === "function";
  const sky = buildSky({ evening, auto, veil: native ? null : evening ? PALETTE.cream : GROUNDS.evening.ground });
  if (!native) { update(); sky?.mount(); return undefined; }
  const x = origin?.x ?? innerWidth / 2, y = origin?.y ?? innerHeight / 2, r = circleRadius(x, y, innerWidth, innerHeight);
  root.dataset.nav = "theme";
  const t = document.startViewTransition(() => { update(); sky?.mount(); }), clear = () => { if (root.dataset.nav === "theme") delete root.dataset.nav; };
  t.ready.then(() => root.animate(auto ? { opacity: [0, 1] } : { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
    { duration: auto ? 1400 : DUR.max, easing: EASE.inOut, pseudoElement: "::view-transition-new(root)" })).catch(() => {});
  t.updateCallbackDone.catch(() => {}); t.finished.then(clear, clear);
  return t;
}

// Pointer parallax for the landing page: writes --px and --py (-1 to 1) on `el`. Off for touch screens and for reduced motion. Returns a stop function.
export function parallax(el) {
  if (!el || isStill() || (typeof matchMedia === "function" && matchMedia("(hover: none), (pointer: coarse)").matches)) return () => {};
  let raf = 0, nx = 0, ny = 0;
  const move = e => { nx = (e.clientX / innerWidth) * 2 - 1; ny = (e.clientY / innerHeight) * 2 - 1; if (!raf) raf = requestAnimationFrame(() => { raf = 0; el.style.setProperty("--px", nx.toFixed(3)); el.style.setProperty("--py", ny.toFixed(3)); }); };
  addEventListener("pointermove", move, { passive: true });
  return () => { removeEventListener("pointermove", move); cancelAnimationFrame(raf); el.style.removeProperty("--px"); el.style.removeProperty("--py"); };
}
