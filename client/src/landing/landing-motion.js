// The landing page's motion: the opening and the drive along the road. It is a separate file, loaded only for a visitor who is signed out and has
// not asked for less motion. If it arrives late or not at all, the page is already complete without it (Landing.jsx). The numbers are in docs/MOTION.md.
import { session } from "../lib/api.js";

// ---- The opening. Its times are in style.css, under [data-intro]; LIMIT is when the mark is taken away. ----
export const KEY = "ff-intro", LIMIT = 2600;
// True the first time in a browser session, and noted at once. Storage that refuses (some private windows) cannot promise "once", so the answer is false.
export function firstTime(store) { try { const s = store(); if (s.getItem(KEY)) return false; s.setItem(KEY, "1"); return true; } catch { return false; } }
// `first`: this code was here before the page was first painted. `top`: the page has not been scrolled. Asked before the session is noted.
export const mayPlay = ({ first, top, user, fx }) => Boolean(first && top && !user && fx);

// ---- Where everything is, from one number: P, the share of the page that has been scrolled. ----
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t, out = t => 1 - (1 - t) ** 3;
export const WORDS = [[.26, -160, 16], [.44, 170, -16], [.62, -150, 14], [.82, 0, 0]];                                // where, sideways px, turn in degrees
export const STICKERS = [[.22, 380, 1], [.36, 520, .9], [.5, 400, 1], [.58, 560, .95], [.74, 520, 1], [.88, 380, .9]]; // where, sideways px, size
export const CAPS = [[.16, .35], [.35, .53], [.53, .71], [.71, .89]];                                                 // from, to
export const depth = (p, P) => -520 - (p - P) * 10200;
export const wordShown = (p, P) => { const z = depth(p, P); return clamp((-40 - z) / 180) * clamp((z + 2500) / 500) * clamp((P - .07) / .07); };
export const stickerShown = (p, P) => { const z = depth(p, P); return clamp((-60 - z) / 180) * clamp((z + 3600) / 800) * clamp((P - .09) / .07); };
export const capShown = ([a, b], P) => (P >= a && P < b ? clamp(Math.min(P - a, b - P) / .03) : 0);
export const daysLeft = P => Math.round(120 * (1 - clamp((P - .1) / .78)));
export const tilt = P => { const t = out(clamp(P / .14)); return { t, deg: 79 * t, narrow: lerp(1, .46, t) }; };
// One step of the pursuit: 0.14 of the way in a sixtieth of a second, the same speed on a faster screen, and exact once it is near.
export const follow = (P, to, ms = 1000 / 60) => { const next = P + (to - P) * (1 - .86 ** (ms * .06)); return Math.abs(to - next) < .00008 ? to : next; };
// A word is laid out 1.3 screens wide (1.2 on a phone) and never larger than 520 px; how wide it looks follows from its depth.
export const wordWidth = width => width * (width < 760 ? 1.2 : 1.3), PROBE = 300, LARGEST = 520;
export const wordSize = (width, atProbe) => Math.min(LARGEST, Math.floor(PROBE * wordWidth(width) / atProbe));

const SIDE = Array.from({ length: 34 }, (_, i) => `${i + 1}px ${Math.round((i + 1) * .9)}px 0 var(--oxblood)`).join(); // the thickness of the letters

// Sets the page moving and returns what makes it an ordinary page again.
export function mount(root, first) {
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)], touched = new Set();
  const [road, ground, bands, dashes, lane, sun, head, hint, days, bar, end, dialog] = [".road", ".ground", ".ground i", ".cl i", ".lane", ".sun", ".head", ".hint", ".days", ".prog i", ".end", "dialog.tq"].map($);
  const edges = $$(".ed"), words = $$(".wd"), letters = $$(".ext"), stickers = $$(".stk"), caps = $$(".cap"), count = days.firstChild;
  const set = (el, k, v) => { touched.add(el); if (el.style[k] !== v) el.style[k] = v; }, on = [];
  const listen = (to, name, f, o) => { to.addEventListener(name, f, o); on.push(() => to.removeEventListener(name, f, o)); };
  let P = 0, goal = 0, idle = 0, last = 0, raf = 0, left = false, squeeze = 1, timer;
  root.dataset.live = "1";
  const measure = () => { const max = document.documentElement.scrollHeight - innerHeight; goal = max > 0 ? clamp(scrollY / max) : 0; };
  // Each word is measured at one size, then set to fill the screen. The labels are measured with it, because in Hindi and Telugu they may be the longer.
  letters.forEach(el => { el.style.textShadow = SIDE; });
  const fit = () => { const max = wordWidth(innerWidth); squeeze = Math.min(1, innerWidth / 1100);
    for (const el of letters) { const tag = el.parentElement.lastChild; el.style.fontSize = PROBE + "px"; tag.style.fontSize = "64px"; touched.add(el).add(tag);
      const w = el.offsetWidth, n = tag.offsetWidth; el.style.fontSize = wordSize(innerWidth, w) + "px"; tag.style.fontSize = Math.floor(64 * Math.min(1, max / n)) + "px"; } };
  const stand = (el, z, x, shown, rest) => { set(el, "visibility", shown < .01 ? "hidden" : "visible"); set(el, "opacity", shown.toFixed(3)); if (shown >= .01) set(el, "transform", `translate3d(${(x * squeeze).toFixed(0)}px,0,${z.toFixed(1)}px) translateX(-50%) ${rest}`); };
  const draw = () => {
    const { t, deg, narrow } = tilt(P), gone = P * 9000, run = gone + idle, down = n => `translateY(${(run % n).toFixed(1)}px)`;
    set(road, "transform", `rotateX(${deg.toFixed(2)}deg) scaleX(${narrow.toFixed(3)})`); set(ground, "transform", `rotateX(${deg.toFixed(2)}deg) scaleX(40)`);
    set(bands, "transform", down(840)); set(dashes, "transform", down(230)); edges.forEach(e => set(e, "transform", down(140)));
    set(lane, "transform", `translateY(${gone.toFixed(1)}px)`); set(lane, "visibility", P > .12 ? "hidden" : "visible"); set(sun, "opacity", (t * .95).toFixed(3));
    set(head, "opacity", (1 - clamp(P / .07)).toFixed(3)); set(hint, "opacity", (1 - clamp(P / .03)).toFixed(3));
    WORDS.forEach(([p, x, turn], i) => stand(words[i], depth(p, P), x, wordShown(p, P), `rotateY(${turn}deg)`));
    STICKERS.forEach(([p, x, size], i) => stand(stickers[i], depth(p, P), x, stickerShown(p, P), `scale(${size})`));
    const n = String(daysLeft(P)); if (count.textContent !== n) count.textContent = n; set(days, "opacity", clamp((P - .1) / .05).toFixed(3));
    caps.forEach((c, i) => { const f = capShown(CAPS[i], P); set(c, "opacity", f.toFixed(3)); set(c, "transform", `translateY(${((1 - f) * 14).toFixed(1)}px)`); });
    const e = clamp((P - .9) / .05); set(end, "opacity", e.toFixed(3)); end.toggleAttribute("data-on", e > .5); set(bar, "transform", `scaleY(${P.toFixed(4)})`);
  };
  // One loop. It runs while the page is catching up with the scroll, and slowly on its own at the start of the road; otherwise it rests.
  const drifting = () => P < .03 && goal < .03 && !dialog.open;
  const frame = now => { raf = 0; if (left || document.hidden) return; const ms = Math.min(50, now - (last || now)); last = now;
    P = follow(P, goal, ms || undefined); if (drifting()) idle += ms * .05; draw(); if (P !== goal || drifting()) raf = requestAnimationFrame(frame); else last = 0; };
  const wake = () => { if (!raf && !left && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  const calm = () => { clearTimeout(timer); delete root.dataset.intro; };
  listen(window, "scroll", () => { measure(); if (goal > .01) calm(); wake(); }, { passive: true });
  listen(window, "resize", () => { fit(); measure(); wake(); }); listen(document, "visibilitychange", wake); listen(dialog, "close", wake);
  // The account card is at the end of the road. When the keyboard, a link or a password manager reaches it, the road is travelled to it.
  listen(end, "focusin", () => { if (goal < .95) scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }); });
  fit(); document.fonts?.ready.then(() => { if (!left) { fit(); wake(); } }); measure(); P = goal; draw(); wake();
  if (mayPlay({ first, top: scrollY < 1, user: session.user(), fx: document.documentElement.classList.contains("fx") }) && firstTime(() => sessionStorage)) { root.dataset.intro = "1"; timer = setTimeout(calm, LIMIT); }
  return () => { left = true; cancelAnimationFrame(raf); calm(); on.forEach(f => f()); delete root.dataset.live; end.removeAttribute("data-on"); count.textContent = "120";
    for (const el of touched) for (const k of ["transform", "opacity", "visibility", "fontSize"]) el.style[k] = ""; };
}
