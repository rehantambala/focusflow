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
