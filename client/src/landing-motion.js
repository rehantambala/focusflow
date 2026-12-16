// The landing page's motion with GSAP. It is a separate file, loaded only for a visitor who is signed out and has not asked for less motion.
// If it arrives late or not at all, the page is already complete without it.
import gsap from "gsap"; import { ScrollTrigger } from "gsap/ScrollTrigger"; import { SplitText } from "gsap/SplitText";
import { DUR, EASE, STAGGER_CAP, STEP, bezier } from "./fx.js"; import { STEPS, paint } from "./story.js";
gsap.registerPlugin(ScrollTrigger, SplitText); gsap.registerEase("ff-out", bezier(EASE.out));

// The headline's letters rise from behind the line, leaning, and straighten. While they move the heading is named for screen readers by its
// label; afterwards the letters are put back together, so the heading is plain text again and can be selected and found.
export function hero(root) {
  const h1 = root.querySelector("h1"); if (!h1) return () => {};
  const split = SplitText.create(h1, { type: "words,chars", mask: "chars", aria: "auto" }), n = split.chars.length;
  const rise = gsap.from(split.chars, { yPercent: 110, skewX: -14, duration: DUR.slow / 1000, ease: "ff-out", stagger: Math.min(STEP, STAGGER_CAP / n) / 1000, onComplete: () => split.revert() });
  return () => { rise.kill(); split.revert(); };
}

// The story. The reader's own scrolling drives it; nothing is taken over. The drawing is held in place while the ten steps pass beside it.
export function story(root) {
  const section = root.querySelector(".story"); if (!section) return () => {};
  const stage = section.querySelector(".stage"), hold = section.querySelector(".stage-hold"), list = section.querySelector(".steps"), at = { p: 0 };
  section.dataset.live = "1"; paint(stage, 0);
  const line = () => (matchMedia("(max-width:860px)").matches ? "90%" : "66%");
  const ctx = gsap.context(() => {
    ScrollTrigger.create({ trigger: hold, start: "top top", end: () => "+=" + Math.max(1, hold.offsetHeight - stage.offsetHeight), pin: stage, pinSpacing: false, anticipatePin: 1, invalidateOnRefresh: true });
    gsap.to(at, { p: STEPS.length, ease: "none", onUpdate: () => paint(stage, at.p), scrollTrigger: { trigger: list.firstElementChild, endTrigger: list.lastElementChild, start: () => `top ${line()}`, end: () => `bottom ${line()}`, scrub: .3, invalidateOnRefresh: true } });
  }, section);
  return () => { ctx.revert(); delete section.dataset.live; paint(stage, STEPS.length); };
}
