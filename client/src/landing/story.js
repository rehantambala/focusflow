// The landing page's story: its ten steps, and the drawing that goes with them. Eight pieces of paper are first the eight parts of a lecture page,
// then eight flashcards, then a plan of seven days and the exam. Every position is worked out from one number, p (0 to 10, one unit a step), so the
// drawing is the same whichever way the reader scrolls and however far they jump. Lengths are in em; the stage sets its own type size.
import { EASE, bezier } from "../theme/motion.js";

export const STEPS = [
  ["You add a lecture page.", "It can be a PDF, a document, slides, a spreadsheet, a photograph of a page or the address of a video."],
  ["The page is read.", "The text is taken from each page, and the page number is kept with it."],
  ["The page is summarised.", "The summary and its sections are written from your own material."],
  ["The key points become cards.", "Each card holds one question, its answer and the line it came from."],
  ["The questions are checked.", "A second check removes a question when it disagrees with the answer."],
  ["Each card is filed by topic.", "Cards are placed under the topics and chapters of your syllabus."],
  ["You answer before you are told.", "You say how sure you are first. The answer appears after that."],
  ["Each card returns on its own date.", "The date depends on how well you remembered it and how sure you were."],
  ["Weak topics are found.", "A mock test shows which topics to work on first, with the number of answers behind each."],
  ["Each day has a plan.", "The timetable is worked backwards from your exam date and made again after each mock test."],
];
// An example, not a learner's material. Study material stays in the language it was written in, so it is not translated.
export const EXAMPLE = [["Deadlock", "Name its four conditions.", 0], ["Joins", "What does a left join keep?", 1], ["Paging", "What does a page table hold?", 0], ["Subnetting", "Hosts in a /26?", 2],
  ["Scheduling", "Why does round robin need a quantum?", 0], ["Indexing", "Why is a B+ tree shallow?", 1], ["Routing", "What does a routing table list?", 2], ["Congestion", "When is the window halved?", 2]];
export const N = EXAMPLE.length, W = 8, H = 5, LIFTED = 3, WEAK = 0;

const clamp = x => Math.max(0, Math.min(1, x)), move = bezier(EASE.inOut), land = bezier(EASE.out);
const part = (p, from, to) => clamp((p - from) / (to - from)), sin = d => Math.sin(d * Math.PI / 180), cos = d => Math.cos(d * Math.PI / 180);
const between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const there = (p, a, b, c, d) => move(part(p, a, b)) * (1 - move(part(p, c, d))); // rises from a to b, stays, and falls from c to d

// A pose is [x, y, z, turn about the page, turn left to right, turn top to bottom, size].
// The page folds down its middle first and opens again, then its four rows close like a fan of paper. Neighbouring edges meet along every crease.
export function fold(i, rows, middle) {
  const col = i % 2, row = i >> 1;
  return [(col - .5) * W * cos(middle), (row - 1.5) * H * cos(rows), (H / 2) * sin(rows) - (W / 2) * sin(middle), 0, (col ? -1 : 1) * middle, (row % 2 ? 1 : -1) * rows, 1];
}
export function fan(slot) { const a = (slot - (N - 1) / 2) * 7; return [18 * cos(a) - 17, 18 * sin(a), slot * .25, a, 180, 0, 1]; }
export const planned = slot => [(slot % 2 - .5) * (W + .5), ((slot >> 1) - 1.5) * (H + .4), 0, 0, 180, 0, 1];
// After a card is answered it goes to the back of the pack and the cards behind it move up.
export const returned = i => (i === LIFTED ? N - 1 : i > LIFTED ? i - 1 : i);
// Days are given to the weakest topic first; the exam takes the last place.
const ORDER = EXAMPLE.map((c, i) => [c[2] === WEAK ? 0 : 1, returned(i), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
export const dayOf = i => ORDER.indexOf(i);

export function pose(i, p) {
  if (p <= 3) return fold(i, 82 * move(part(p, 2.35, 2.95)), 34 * there(p, 2, 2.2, 2.25, 2.45));
  if (p <= 6) return between(fold(i, 82, 0), fan(i), move(part(p, 3 + i * .04, 3.6 + i * .04)));
  let at = fan(i);
  if (i === LIFTED) at = between(at, [0, -.5, 5, 0, 180, 0, 1.3], there(p, 6.05, 6.4, 7.05, 7.45)); // taken from the pack to be answered
  at = between(at, fan(returned(i)), move(part(p, 7.1, 7.6)));
  if (EXAMPLE[i][2] === WEAK) at = between(at, [at[0] + 2, ...at.slice(1)], there(p, 8.1, 8.4, 9, 9.1));
  const d = dayOf(i); return between(at, planned(d), move(part(p, 9 + d * .04, 9.55 + d * .04)));
}
export const css = ([x, y, z, rz, ry, rx, s]) => `translate3d(${x.toFixed(2)}em,${y.toFixed(2)}em,${z.toFixed(2)}em) rotateZ(${rz.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) scale(${s.toFixed(3)})`;

// What is printed on each piece at p, as opacities from 0 to 1, and the two counts under the drawing.
export const marks = (i, p) => ({ tick: land(part(p, 4.1 + i * .08, 4.3 + i * .08)), tab: land(part(p, 5.1 + i * .06, 5.3 + i * .06)), sure: i === LIFTED ? there(p, 6.4, 6.5, 7, 7.1) : 0,
  veil: EXAMPLE[i][2] === WEAK ? 0 : .6 * there(p, 8.1, 8.4, 9, 9.15), plan: move(part(p, 9.35 + dayOf(i) * .04, 9.6 + dayOf(i) * .04)), shade: (i >> 1) % 2 ? .22 * part(p, 2.35, 2.95) : .08 * part(p, 2.35, 2.95) });
export const cardsAt = p => Math.round(N * part(p, 3.2, 3.9)), daysAt = p => Math.round((N - 1) * part(p, 9.3, 9.9));

// Writes the drawing for p. Only values that changed are written.
const was = new WeakMap(), put = (el, k, v) => { if (!el) return; let m = was.get(el); if (!m) was.set(el, m = {}); if (m[k] === v) return; m[k] = v; if (k === "text") el.textContent = v; else if (k === "on") el.dataset.on = v; else el.style[k] = v; };
export function paint(stage, p) {
  const all = s => stage.querySelectorAll(s);
  stage.parts ||= { piece: [...all(".piece")].map(el => ({ el, ...Object.fromEntries(["tick", "tab", "sure", "veil", "plan", "shade"].map(k => [k, el.querySelector(`.p-${k}`)])) })), hole: [...all(".hole")], tilt: stage.querySelector(".paper"), scan: stage.querySelector(".scan"), cards: stage.querySelector(".n-cards"), days: stage.querySelector(".n-days") };
  const { piece, hole, tilt, scan, cards, days } = stage.parts, arrive = 1 - land(part(p, 0, .8));
  piece.forEach((x, i) => { put(x.el, "transform", css(pose(i, p))); const m = marks(i, p); for (const k in m) put(x[k], "opacity", m[k].toFixed(2)); });
  put(tilt, "transform", `translateY(${(arrive * 2).toFixed(2)}em) rotateX(${(arrive * 24).toFixed(2)}deg) rotateZ(${(arrive * -5).toFixed(2)}deg)`);
  put(scan, "opacity", (.55 * there(p, 1, 1.1, 1.85, 1.95)).toFixed(2)); put(scan, "transform", `translate3d(0,${(-9.5 + 19 * part(p, 1.05, 1.9)).toFixed(2)}em,.1em)`);
  hole.forEach((h, k) => put(h, "on", p > k + .08 ? "1" : "0")); put(cards, "text", String(cardsAt(p))); put(days, "text", String(daysAt(p)));
}
