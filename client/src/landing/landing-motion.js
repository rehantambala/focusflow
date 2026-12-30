// The landing page's motion: the opening, the stroke that covers the first screen as it is scrolled, the days that count down on it, and the stroke
// over each step as the next one arrives. It is a separate file, loaded only for a visitor who is signed out and has not asked for less motion.
// If it arrives late or not at all, the page is already complete without it (Landing.jsx).
import { session } from "../lib/api.js";

// The opening, once in a browser session: the stroke covers the page with the name on it (COVER ms) and leaves (LEAVE ms). The same times are in style.css under [data-intro].
export const KEY = "ff-intro", COVER = 980, LEAVE = 820;
// True the first time in a browser session, and noted at once. Storage that refuses (some private windows) cannot promise "once", so the answer is false.
export function firstTime(store) { try { const s = store(); if (s.getItem(KEY)) return false; s.setItem(KEY, "1"); return true; } catch { return false; } }
// `first`: this code was here before the page was first painted. `top`: the page has not been scrolled. Asked before the session is noted.
export const mayPlay = ({ first, top, user, fx }) => Boolean(first && top && !user && fx);

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// Everything on the first screen follows from p, the share of it that has been scrolled: the stroke covers it, the days fall from 120 to none, and the stroke leaves.
export const stage = p => { const cover = clamp(p / .36), leave = clamp((p - .8) / .19); return { cover, leave, days: Math.round(120 * (1 - clamp((p - .4) / .36))), number: cover < 1 ? 0 : 1 - clamp(leave * 3) }; };
// One step of the pursuit: 0.16 of the way in a sixtieth of a second, the same speed on a faster screen, and exact once it is near.
export const follow = (at, to, ms = 1000 / 60) => { const next = at + (to - at) * (1 - .84 ** (ms * .06)); return Math.abs(to - next) < .0008 ? to : next; };
// How much of a step is crossed out when the top of the next one stands at `top` in a window `high` tall.
export const crossed = (top, high) => clamp((high * 1.02 - top) / (high * .62));

export function mount(root, first) {
  const q = s => root.querySelector(s), run = q(".run"), path = q(".mk0 path"), hero = q(".hero"), under = q(".under"), days = q(".trav"), n = q(".trav .big-n"), steps = [...root.querySelectorAll(".stp li")];
  const strokes = steps.map(li => li.querySelector(".sc path")), html = document.documentElement; let want = 0, at = 0, raf = 0, last = 0, timer;
  const show = (el, on) => { el.style.visibility = on ? "visible" : "hidden"; };
  const paint = () => { const s = stage(at); path.style.strokeDashoffset = s.leave ? -s.leave : 1 - s.cover; show(path, s.cover > 0 && s.leave < 1); show(hero, s.cover < 1); show(under, s.cover >= 1); show(days, s.number > 0);
    days.style.opacity = s.number; n.textContent = s.days; days.dataset.n = s.days === 0 ? "none" : s.days === 1 ? "one" : "many"; };
  const frame = now => { raf = 0; at = follow(at, want, last ? Math.min(50, now - last) : undefined); last = now; paint(); if (at !== want) raf = requestAnimationFrame(frame); else last = 0; };
  const look = () => { const r = run.getBoundingClientRect(), span = r.height - innerHeight; want = span > 0 ? clamp(-r.top / span) : 0; if (!raf && at !== want) raf = requestAnimationFrame(frame);
    strokes.forEach((p, i) => { if (p) p.style.strokeDashoffset = 1 - crossed(steps[i + 1].getBoundingClientRect().top, innerHeight); }); };
  if (mayPlay({ first, top: scrollY < 8, user: session.user(), fx: html.classList.contains("fx") }) && firstTime(() => sessionStorage)) {
    root.dataset.intro = "cover"; timer = setTimeout(() => { root.dataset.intro = "leave"; timer = setTimeout(() => { delete root.dataset.intro; }, LEAVE); }, COVER); }
  root.dataset.live = ""; look(); at = want; paint(); addEventListener("scroll", look, { passive: true }); addEventListener("resize", look);
  return () => { clearTimeout(timer); cancelAnimationFrame(raf); removeEventListener("scroll", look); removeEventListener("resize", look); delete root.dataset.live; delete root.dataset.intro;
    for (const el of [path, hero, under, days, ...strokes.filter(Boolean)]) el.removeAttribute("style"); };
}
