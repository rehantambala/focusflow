// The easings, shared by the style sheet (--e-*), the browser's own animations and code that computes a frame itself. No browser is needed here.
export const EASE = { out: "cubic-bezier(.2,.7,.2,1)", inOut: "cubic-bezier(.65,0,.35,1)", spring: "cubic-bezier(.34,1.56,.64,1)", nav: "cubic-bezier(.32,.72,0,1)" };
// An easing as a plain function, for code that computes a frame itself (the landing page's scenes).
export function bezier(css) {
  const [x1, y1, x2, y2] = css.match(/-?[\d.]+/g).map(Number), at = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  return x => { if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1; let lo = 0, hi = 1, t = x; for (let i = 0; i < 24; i++) { if (at(x1, x2, t) < x) lo = t; else hi = t; t = (lo + hi) / 2; } return at(y1, y2, t); };
}

// Motion helpers written from the formulae in the UIKitCore scroll and spring analysis (build 24A446).
// Only operations and values are reused; the report grades the coefficients' device meanings as inferred.
export const RUBBER = { touch: 0.55, smallTrackpad: 0.715, largeTrackpad: 0.17, mouse: 0.4, discreteMouse: 0.5 };

// Displacement past an edge: d * (1 - 1 / (c * x / d + 1)). It approaches d and never reaches it.
export function rubberBand(x, d, c = RUBBER.touch) {
  if (Math.abs(d) < 2 ** -52) return x;
  const a = Math.abs(x);
  return Math.sign(x) * d * (1 - 1 / ((c * a) / d + 1));
}

// Time for a spring (m x'' = -k x - b x') to settle to `threshold`.
// 0 < zeta < 1: ln((1 + |A|) / threshold) / (zeta w0), A = (zeta w0 - v0) / (w0 sqrt(1 - zeta^2)), as in the report.
// zeta >= 1: the report's closed-form coefficients are not reproduced here, so the critically damped
// response (1 + (w0 - v0) t) e^(-w0 t) is scanned for its last crossing of the threshold.
export function springDuration(m, k, b, v0 = 0, threshold = 1e-3) {
  const w0 = Math.sqrt(k / m), z = Math.max(0, b / (2 * Math.sqrt(m * k)));
  if (z === 0) return Infinity;
  if (z < 1) {
    const A = (z * w0 - v0) / (w0 * Math.sqrt(1 - z * z));
    return Math.log((Math.abs(A) < 2 ** -23 ? 1 : 1 + Math.abs(A)) / threshold) / (z * w0);
  }
  let last = 0;
  for (let t = 0; t < 20; t += 0.001) if (Math.abs((1 + (w0 - v0) * t) * Math.exp(-w0 * t)) > threshold) last = t;
  return last;
}

// A spring from a response time (seconds) and a damping ratio. response 0.5 gives k = 157.9, as in the report's example.
export function springFor(response, zeta = 0.85, v0 = 0) {
  const k = (2 * Math.PI / response) ** 2, b = 2 * zeta * Math.sqrt(k);
  return { mass: 1, stiffness: k, damping: b, duration: springDuration(1, k, b, v0) };
}

// Where a card held by a finger is drawn: it follows the finger up to `limit`, then gives way less and less and never passes limit + slack.
export const held = (dx, limit, slack) => (Math.abs(dx) <= limit ? dx : Math.sign(dx) * (limit + rubberBand(Math.abs(dx) - limit, slack)));
// What letting go means: 1 (right), -1 (left) or 0 (back to its place). A card is let go past a third of its width, or with a flick of at least
// half a pixel a millisecond in the same direction after 48 px, so a small slip rates nothing.
export const swiped = (dx, velocity, width) => (Math.abs(dx) > width / 3 && velocity * dx >= 0 || (Math.abs(dx) > 48 && Math.abs(velocity) >= .5 && velocity * dx > 0) ? Math.sign(dx) : 0);
