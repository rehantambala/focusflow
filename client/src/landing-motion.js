// The landing page's motion with GSAP. It is a separate file, loaded only for a visitor who is signed out and has not asked for less motion.
// If it arrives late or not at all, the page is already complete without it.
import gsap from "gsap"; import { SplitText } from "gsap/SplitText";
import { DUR, EASE, STAGGER_CAP, STEP, bezier } from "./fx.js";
gsap.registerPlugin(SplitText); gsap.registerEase("ff-out", bezier(EASE.out));

// The headline's letters rise from behind the line, leaning, and straighten. While they move the heading is named for screen readers by its
// label; afterwards the letters are put back together, so the heading is plain text again and can be selected and found.
export function hero(root) {
  const h1 = root.querySelector("h1"); if (!h1) return () => {};
  const split = SplitText.create(h1, { type: "words,chars", mask: "chars", aria: "auto" }), n = split.chars.length;
  const rise = gsap.from(split.chars, { yPercent: 110, skewX: -14, duration: DUR.slow / 1000, ease: "ff-out", stagger: Math.min(STEP, STAGGER_CAP / n) / 1000, onComplete: () => split.revert() });
  return () => { rise.kill(); split.revert(); };
}
