import assert from "node:assert/strict"; import { held, rubberBand, springDuration, springFor, swiped, RUBBER } from "../src/theme/motion.js";
const near = (a, b, e) => assert.ok(Math.abs(a - b) <= e, `${a} is not within ${e} of ${b}`);
// Figures quoted in the report (c = 0.55, d = 844 pt)
near(rubberBand(819, 844, 0.55), 293.7, 0.05); near(rubberBand(16880, 844, 0.55), 773.7, 0.05);
near(rubberBand(100, 844, RUBBER.smallTrackpad), 65.9, 0.05); near(rubberBand(1688, 844, RUBBER.largeTrackpad), 214.1, 0.05);
assert.equal(rubberBand(50, 0, 0.55), 50); assert.ok(rubberBand(1e9, 844) < 844);
// Spring duration table (m = 1, k = 157.9, zeta = 0.7)
const b = 2 * 0.7 * Math.sqrt(157.9);
for (const [v, t] of [[-5, 0.891], [0, 0.863], [2, 0.849], [5, 0.825]]) near(springDuration(1, 157.9, b, v), t, 0.001);
near(springDuration(1, 157.9, b, 0.7 * Math.sqrt(157.9)), 0.785, 0.001);
const c = springDuration(1, 157.9, 2 * Math.sqrt(157.9)); assert.ok(c > 0.73 && c < 0.74);
near(springFor(0.5).stiffness, 157.9, 0.1);
console.log("motion tests passed");

// The flashcard under a finger: it follows, then resists, and only a clear swipe rates it.
assert.equal(held(80, 100, 60), 80); assert.ok(held(200, 100, 60) > 100 && held(9999, 100, 60) < 160); assert.equal(held(-200, 100, 60), -held(200, 100, 60));
assert.deepEqual([[150, 0, 360], [-150, 0, 360], [60, .8, 360], [-60, -.8, 360], [60, .2, 360], [30, 2, 360], [60, -.8, 360], [150, -.6, 360]].map(a => swiped(...a)), [1, -1, 1, -1, 0, 0, 0, 0]);
