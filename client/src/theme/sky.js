// The sky that plays over a change of theme: the sun and the moon on their arcs behind the scalloped border, paper clouds and small burst marks.
// It is decoration only: aria-hidden, never in the way of the pointer, and removed when it ends. Only transform and opacity move (see style.css).
export const SKY_MS = { manual: 1500, auto: 1800 }; // the whole change, in milliseconds
export const STARS = 40;
const SPREAD = 0.618034; // the golden ratio spreads the marks evenly without a random number
const frac = n => n - Math.floor(n);
const BURST = '<svg viewBox="0 0 20 20" focusable="false"><path d="M10 1.5V6M10 14V18.5M1.5 10H6M14 10H18.5M4 4L7 7M13 13L16 16M16 4L13 7M7 13L4 16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>';

const CLOUD = '<svg viewBox="0 0 120 48" focusable="false"><path d="M4 46 A16 16 0 0 1 18 22 A22 22 0 0 1 58 12 A18 18 0 0 1 92 20 A14 14 0 0 1 116 46 Z" fill="currentColor" stroke="var(--brown)" stroke-width="2"/></svg>';
export const CLOUDS = [[8, 14, 150], [58, 8, 190], [34, 34, 120]]; // left %, top %, width in px
export const starAt = i => ({ left: +(2 + frac((i + 1) * SPREAD) * 94).toFixed(1), top: +(3 + frac((i + 1) * SPREAD * SPREAD * 7) * 66).toFixed(1), delay: Math.round(((i * 7) % STARS) / STARS * 600), size: 10 + (i % 4) * 4 });

export function buildSky({ evening, auto = false, veil = null }) {
  if (typeof document === "undefined" || !document.body?.append) return null;
  const ms = auto ? SKY_MS.auto : SKY_MS.manual, sky = document.createElement("div");
  sky.className = `sky ${evening ? "sky-dusk" : "sky-dawn"}${auto ? " sky-gentle" : ""}`; sky.setAttribute("aria-hidden", "true"); sky.style.setProperty("--sky-ms", ms + "ms");
  const stars = Array.from({ length: STARS }, (_, i) => { const s = starAt(i); return `<i class="sky-star" style="left:${s.left}%;top:${s.top}%;width:${s.size}px;height:${s.size}px;animation-delay:${s.delay}ms">${BURST}</i>`; }).join("");
  const clouds = CLOUDS.map(([left, top, width], i) => `<i class="sky-cloud" style="left:${left}%;top:${top}%;width:${width}px;--to:${i % 2 ? 60 : -60}px">${CLOUD}</i>`).join("");
  sky.innerHTML = (veil ? `<div class="sky-veil" style="background:${veil}"></div>` : "") + stars + '<div class="sky-orbit sky-sun"><i></i></div><div class="sky-orbit sky-moon"><i></i></div>' + clouds + '<div class="sky-border"></div>';
  return { el: sky, ms, mount() { document.querySelectorAll(".sky").forEach(x => x.remove()); document.body.append(sky); setTimeout(() => sky.remove(), ms); } };
}
