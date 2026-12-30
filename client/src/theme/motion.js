// The easings, shared by the style sheet (--e-*), the browser's own animations and code that computes a frame itself. No browser is needed here.
export const EASE = { out: "cubic-bezier(.2,.7,.2,1)", inOut: "cubic-bezier(.65,0,.35,1)", spring: "cubic-bezier(.34,1.56,.64,1)", nav: "cubic-bezier(.32,.72,0,1)" };
// An easing as a plain function, for code that computes a frame itself (the landing page's scenes).
export function bezier(css) {
  const [x1, y1, x2, y2] = css.match(/-?[\d.]+/g).map(Number), at = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  return x => { if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1; let lo = 0, hi = 1, t = x; for (let i = 0; i < 24; i++) { if (at(x1, x2, t) < x) lo = t; else hi = t; t = (lo + hi) / 2; } return at(y1, y2, t); };
}
