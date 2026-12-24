// The landing page's motion: the opening sequence, the tilt of the ticket, and the story with GSAP. It is a separate file, loaded only for a
// visitor who is signed out and has not asked for less motion. If it arrives late or not at all, the page is already complete without it.
import gsap from "gsap"; import { ScrollTrigger } from "gsap/ScrollTrigger";
import { STEPS, paint } from "./story.js"; import { session } from "../lib/api.js"; import { t } from "../lib/i18n.js";
gsap.registerPlugin(ScrollTrigger);

// ---- The opening sequence. The times are in style.css and docs/MOTION.md; LIMIT ends it even if an animation never reports its end. ----
export const KEY = "ff-intro", LIMIT = 6500;
// True the first time in a browser session, and noted at once. Storage that refuses (some private windows) cannot promise "once", so the answer is false.
export function firstTime(store) { try { const s = store(); if (s.getItem(KEY)) return false; s.setItem(KEY, "1"); return true; } catch { return false; } }
// `first`: this code was here before the page was first painted. Without that the hero would be seen and then covered.
export const mayPlay = ({ first, fresh, user, fx }) => Boolean(first && fresh && !user && fx);

// The example stays in English in every language.
const QUESTION = "A ball is thrown straight up. At its highest point, what is its acceleration?", OPTIONS = ["Zero", "9.8 m/s² downward", "9.8 m/s² upward", "Its maximum value"], TOPIC = "Physics · Kinematics";
const REASON = "Gravity acts through the whole flight, so the acceleration stays 9.8 m/s² downward even when the speed is zero.";
const scene = () => `<button type="button" class="lk">${t("Skip intro")}</button><div class="iv-s" aria-hidden="true"><div class="iv-in"><p class="lab">${t("Example")} · ${TOPIC}</p>
  <p class="iv-q">${QUESTION.split(" ").map((w, i) => `<span style="--k:${i}">${w}</span>`).join(" ")}</p>
  <div class="iv-o">${OPTIONS.map((o, i) => `<div style="--k:${i}"${i === 1 ? ' class="on"' : ""}><i></i><span><b>${"ABCD"[i]}</b> ${o}</span></div>`).join("")}</div>
  <div class="iv-c"><p class="lab">${t("How sure are you?")}</p><div>${["Guessing", "Fairly sure", "Certain"].map((c, i) => `<div${i === 2 ? ' class="on"' : ""}><i></i><span>${t(c)}</span></div>`).join("")}</div></div>
  <div class="iv-b E">${t("Check answer")}</div></div>
  <div class="iv-t"><p class="lab">${t("Example")} · ${TOPIC}</p><p class="H iv-ok">${t("Correct")}</p><p class="iv-y">${REASON}</p><p class="E iv-r">${t("{certainty}, and correct", { certainty: t("Certain") })}</p></div></div>`;
function intro(root) {
  const page = document.getElementById("root"), box = document.createElement("div"); box.className = "iv"; box.innerHTML = scene();
  document.body.prepend(box); page.inert = true; root.dataset.intro = "1";
  const clear = () => { clearTimeout(timer); document.removeEventListener("keydown", key); box.remove(); page.inert = false; };
  // The reader may have scrolled meanwhile, so the focus moves and the page does not.
  const end = () => { clear(); const h1 = root.querySelector("h1"); h1.tabIndex = -1; h1.focus({ preventScroll: true }); };
  const skip = () => { delete root.dataset.intro; end(); }, key = e => { if (e.key === "Escape") skip(); }, timer = setTimeout(end, LIMIT);
  box.firstChild.addEventListener("click", skip); document.addEventListener("keydown", key);
  box.addEventListener("animationend", e => { if (e.target === box) end(); });
  return () => { clear(); delete root.dataset.intro; };
}

// ---- The tilt, while the pointer is over the ticket: x and y run from -1 to 1, and the two turns together never pass six degrees. ----
export function tiltFor(x, y, max = 6) { const k = max / Math.max(1, Math.hypot(x, y)); return [-y * k, x * k]; }
function tilt(root) {
  const el = root.querySelector(".tkt"), card = el.firstChild; if (!matchMedia("(hover:hover) and (pointer:fine)").matches) return () => {};
  let raf = 0, at;
  const draw = () => { raf = 0; const r = el.getBoundingClientRect(), [x, y] = tiltFor((at.clientX - r.left) / r.width * 2 - 1, (at.clientY - r.top) / r.height * 2 - 1);
    if (document.documentElement.classList.contains("fx")) card.style.transform = `perspective(900px) rotateX(${x.toFixed(2)}deg) rotateY(${y.toFixed(2)}deg)`; };
  const move = e => { at = e; raf ||= requestAnimationFrame(draw); }, rest = () => { cancelAnimationFrame(raf); raf = 0; card.style.transform = ""; };
  el.addEventListener("pointermove", move, { passive: true }); el.addEventListener("pointerleave", rest);
  return () => { rest(); el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", rest); };
}

// Starts everything and returns what takes it down again.
export function mount(root, first) {
  const fresh = firstTime(() => sessionStorage), off = [tilt(root), story(root)];
  if (mayPlay({ first, fresh, user: session.user(), fx: document.documentElement.classList.contains("fx") })) off.push(intro(root));
  return () => off.forEach(f => f());
}

// The story. The reader's own scrolling drives it; nothing is taken over. The drawing is held in place while the ten steps pass beside it.
function story(root) {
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
