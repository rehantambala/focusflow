import { useLayoutEffect, useMemo, useRef } from "react"; import { t } from "../lib/i18n.js"; import { useTier } from "./ui.jsx";
// The senior engineer at the board, drawn for FocusFlow (design/highlighter/figure.js). Each symbol is a set of chalk strokes; her hand follows the end of the
// stroke being drawn, and then she marks the term that makes the equation hard. Her raised arm is drawn before her head, because she faces the board; she stays far enough
// from its left edge (290) for her folder to be seen whole. Each symbol: its width, then its strokes.
const G = {
  rho: [52, "M6 24C8 6 8 -10 12 -26C16 -44 38 -48 44 -32C50 -14 34 2 22 0C14 -2 11 -8 11 -14"],
  d: [54, "M14 -58C26 -74 46 -66 46 -42C46 -14 36 2 22 2C8 2 4 -14 12 -26C20 -38 38 -36 45 -26"],
  u: [54, "M6 -42C6 -22 6 0 20 0C32 0 38 -14 40 -42C39 -24 38 -6 47 0", "M8 -60H42L34 -67M42 -60L34 -53"],
  t: [36, "M16 -62C15 -40 12 -14 18 -3C21 2 28 0 31 -5", "M4 -42H30"],
  "(": [27, "M23 -84C2 -58 2 -8 23 20"], ")": [30, "M6 -84C27 -58 27 -8 6 20"],
  "[": [28, "M23 -86H8V22H23"], "]": [30, "M6 -86H21V22H6"],
  ".": [18, "M8 -25L9.5 -23.5"], n: [64, "M6 -62H58L32 2L6 -62"],
  "=": [58, "M8 -34H48", "M8 -17H48"], "-": [52, "M7 -26H44"], "+": [54, "M7 -26H45", "M26 -45V-7"],
  p: [52, "M10 -42V26", "M10 -32C18 -48 42 -46 42 -22C42 2 20 6 10 -8"],
  mu: [54, "M10 -42V24", "M10 -14C12 4 34 4 38 -10L40 -42C39 -20 39 -4 48 -1"],
  g: [52, "M42 -34C34 -48 8 -46 8 -22C8 2 34 4 42 -14", "M43 -44V6C43 28 14 30 8 16", "M10 -60H44L36 -67M44 -60L36 -53"],
  T: [44, "M4 -60H40", "M22 -60V0"],
  2: [46, "M6 -50C10 -70 40 -68 38 -46C36 -28 14 -14 6 0H42"],
  3: [44, "M8 -62C24 -74 42 -58 32 -44C28 -36 20 -36 18 -36C36 -36 46 -16 32 -4C22 4 10 0 5 -8"]
};
const moved = (d, x, y, k) => d.replace(/([MLHVC])([^MLHVC]*)/g, (_, c, r) => c + (r.trim() ? r.trim().split(/[\s,]+/).map(Number) : []).map((v, i) => +(c === "H" ? x + v * k : c === "V" ? y + v * k : i % 2 ? y + v * k : x + v * k).toFixed(1)).join(" "));
// The equation, one line at a time. An array is a fraction, ^T a raised T, and < and > enclose the marked term.
const LINES = [[["rho", "(", [["d", "u"], ["d", "t"]], "+", "<", "(", "u", ".", "n", ")", "u", ">", ")", "=", "-", "n", "p"], 150], [["+", "n", ".", "[", "mu", "(", "n", "u", "+", "(", "n", "u", ")", "^T", ")", "]"], 262], [["-", "n", "(", [["2"], ["3"]], "mu", "n", ".", "u", ")", "+", "rho", "g"], 372]];
function equation() {
  const out = [], hot = {}, ends = [];
  const set = (list, x, y, k) => { for (const s of list) {
    if (Array.isArray(s)) { const m = k * .74, w = a => a.reduce((n, q) => n + G[q][0] * m, 0), W = Math.max(w(s[0]), w(s[1])) + 8 * k;
      set(s[0], x + (W - w(s[0])) / 2, y - 34 * k, m); out.push(`M${(x + 2).toFixed(1)} ${(y - 26 * k).toFixed(1)}H${(x + W - 2).toFixed(1)}`); set(s[1], x + (W - w(s[1])) / 2, y + 34 * k, m); x += W + 6 * k; }
    else if (s === "^T") { set(["T"], x - 2 * k, y - 44 * k, k * .55); x += 24 * k; }
    else if (s === "<") Object.assign(hot, { a: x, y, i: out.length });
    else if (s === ">") Object.assign(hot, { b: x, j: out.length });
    else { for (const d of G[s].slice(1)) out.push(moved(d, x, y, k)); x += G[s][0] * k; } } return x; };
  for (const [list, y] of LINES) ends.push([58, set(list, 58, y, .86), y]);
  const line = (a, b, y) => `M${a + 16} ${y - 24}C${a + (b - a) * .3} ${y - 33} ${a + (b - a) * .7} ${y - 17} ${b - 12} ${y - 28}`;
  return { out, i: hot.i, j: hot.j, hot: [line(hot.a, hot.b, hot.y)], all: ends.map(([a, b, y]) => line(a - 14, b + 10, y)) };
}
const DRAWN = {page:["M270 150H450L530 230V580H270Z","M450 150V230H530","M320 300H480","M320 360H450","M320 420H480","M320 480H410"],
book:["M390 260C320 200 210 200 130 226V540C210 514 320 514 390 574C460 514 570 514 650 540V226C570 200 460 200 390 260Z","M390 260V574"],
cal:["M190 210H590V580H190Z","M190 300H590","M280 160V250","M500 160V250","M260 370H310","M365 370H415","M470 370H520","M260 450H310","M365 450H415","M470 450H520","M260 520H310"],
film:["M160 210H620V560H160Z","M340 310L470 385L340 460Z","M160 270H620"],
key:["M250 330A78 78 0 1 0 250 332","M250 331H600V410","M530 331V392"],
stop:["M230 160H470L550 240V590H230Z","M320 330L460 480","M460 330L320 480"]};
const SMEAR = "M40 250C200 190 300 300 460 220C560 180 640 260 730 210";
const Woman = () => (<g data-p="whole" transform="translate(500 640)">
<g>
<path d="M-104 34L-148 150Q-166 190 -174 150L-178 112" fill="none" stroke="var(--hair)" strokeWidth="70" strokeLinecap="round" strokeLinejoin="round" /><path d="M-104 34L-148 150Q-166 190 -174 150L-178 112" fill="none" stroke="var(--jacket)" strokeWidth="58" strokeLinecap="round" strokeLinejoin="round" />
<path d="M-206 88L-151 80" stroke="var(--white)" strokeWidth="17" strokeLinecap="round" />
<g transform="translate(70 40) rotate(-8 -236 -40)"><path d="M-330-142H-196V34H-330Z" fill="var(--ledge)" stroke="var(--hair)" strokeWidth="6" strokeLinejoin="round" /><path className="wt" d="M-316-154H-184V20H-316Z" /><path className="ln" d="M-298-126h92M-298-100h78M-298-48h92M-298-22h60" /><path d="M-296-74h76" stroke="var(--mark)" strokeWidth="16" strokeLinecap="round" /></g>
<path className="sk" d="M-208 74c-20-2-26 16-10 22c-12 4-10 20 4 20c4 12 26 10 38 0c14-12 16-34 4-42c-10-6-24-4-36 0z" />
</g>
<path data-p="arm-out" d="M112 26L190 -120L100 -300" fill="none" stroke="var(--hair)" strokeWidth="72" strokeLinecap="round" strokeLinejoin="round" />
<path data-p="arm" d="M112 26L190 -120L100 -300" fill="none" stroke="var(--jacket)" strokeWidth="60" strokeLinecap="round" strokeLinejoin="round" />
<path data-p="cuff" d="M70 -310L130 -320" fill="none" stroke="var(--white)" strokeWidth="17" strokeLinecap="round" />
<g data-p="hand" transform="translate(90 -330)"><path d="M-8-22L-20-48" stroke="var(--white)" strokeWidth="9" strokeLinecap="round" /><path className="sk" d="M-24 10C-34-6-26-26-10-30C-6-40 10-40 12-30C24-34 32-22 26-10C34 0 28 22 14 28H-12C-20 26-24 18-24 10Z" /><path className="ln" d="M-10-30q-2 12 6 16M12-30q-2 10 2 16M26-10q-10-2-14 4" /></g>
<g data-p="lean">
<path className="ln" d="M-96 330V420M96 330V420" />
<path d="M-104 300H104L112 460H-112Z" fill="var(--jacket-shade)" stroke="var(--hair)" strokeWidth="6" />
<path className="sk" d="M-27-88C-27-54-32-40-46-26H46C32-40 27-54 27-88Z" />
<path className="jk" d="M-46-34C-84-24-128-14-140 24C-150 70-124 130-120 186C-118 232-126 280-128 330H-4L0 236L4 330H128C126 280 118 232 120 186C124 130 150 70 140 24C128-14 84-24 46-34Q0-10-46-34Z" />
<path className="ln" d="M0-18V236M-70 60C-62 120-66 200-76 268M70 60C62 120 66 200 76 268M-132 40C-116 44-112 70-114 96M132 40C116 44 112 70 114 96" />
<path className="wt" d="M-46-36C-30-60 30-60 46-36L40-46C26-68-26-68-40-46Z" />
<path className="jk" d="M-54-32C-34-52 34-52 54-32C36-8-36-8-54-32Z" />
<g data-p="head">
<path className="sk" d="M-72-170c-19-9-25 28-4 40M72-170c19-9 25 28 4 40" /><circle cx="-78" cy="-122" r="5.5" fill="var(--white)" stroke="var(--hair)" strokeWidth="3" /><circle cx="78" cy="-122" r="5.5" fill="var(--white)" stroke="var(--hair)" strokeWidth="3" />
<path className="hr" d="M-76-150C-88-232-46-272 0-272C46-272 88-232 76-150C72-108 44-80 0-78C-44-80-72-108-76-150Z" />
<path className="sv" d="M-10-270C-50-232-58-160-26-112M10-270C50-232 58-160 26-112M-44-256C-78-214-74-150-36-104M44-256C78-214 74-150 36-104M0-271V-128" />
<path d="M-30-264C-66-222-66-156-30-108M22-268C42-228 44-168 16-122" fill="none" stroke="var(--jacket-shade)" strokeWidth="6" strokeLinecap="round" />
<path className="hr" d="M-40-104C-40-130-22-140 0-140C22-140 40-130 40-104C40-78 22-66 0-66C-22-66-40-78-40-104Z" />
<path className="sv" d="M-26-106C-24-126 18-130 24-106C26-88-8-82-12-100C-12-110 8-112 10-102" />
<path className="ln" d="M-76-160l-10-7M76-160l10-7" strokeWidth="6" />
</g>
</g>
</g>);
const Ledge = ({ broken }) => (<g><rect y="690" width="900" height="17" rx="8" fill="var(--ledge)" />{broken ? <><rect x="150" y="673" width="50" height="17" rx="6" fill="var(--white)" /><rect x="222" y="672" width="30" height="17" rx="6" fill="var(--white)" transform="rotate(24 237 680)" /></> : <rect x="150" y="673" width="104" height="17" rx="7" fill="var(--white)" />}
  <path d="M330 662h152v28H330z" fill="var(--mark)" /><path d="M440 662h12v28h-12z" fill="var(--hair)" /><path d="M560 640h130v50H560z" fill="var(--jacket)" /><path d="M560 672h130v18H560z" fill="var(--jacket-shade)" /></g>);

// The movement. It runs only while the board is on the screen and the tab is shown, and it ends when the last stroke is down. The result undoes it.
const between = (a, b, v) => Math.max(a, Math.min(b, v)), ease = u => (u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2);
export function write(svg, still) {
  const one = s => svg.querySelector(`[data-p="${s}"]`), [whole, head, lean, hand, armOut, arm, cuff] = ["whole", "head", "lean", "hand", "arm-out", "arm", "cuff"].map(one);
  const marks = [...svg.querySelectorAll(".mkk")], strokes = [...svg.querySelectorAll(".ch")], all = [...strokes, ...marks];
  const A = 242, B = 232, REST = [655, 300], END = 455; let bx = 290, vx = 0, lift = 0, hx = 330, hy = 330;
  const pose = br => { const sx = 112, sy = 26; lift += (between(0, 154, Math.hypot(hx - bx - sx, hy - 726 - sy) - A - B + 8) - lift) * .2;
    const y0 = 726 - lift + br; let dx = hx - bx - sx, dy = hy - y0 - sy, d = Math.hypot(dx, dy); const most = A + B - 5; if (d > most) { dx *= most / d; dy *= most / d; d = most; }
    const a = Math.atan2(dy, dx) + Math.acos(between(-1, 1, (A * A + d * d - B * B) / (2 * A * d))), ex = sx + Math.cos(a) * A, ey = sy + Math.sin(a) * A, wx = sx + dx, wy = sy + dy, f = (p, r, u) => p + (r - p) * u;
    const D = `M${sx} ${sy}L${f(ex, sx, .2)} ${f(ey, sy, .2)}Q${ex} ${ey} ${f(ex, wx, .2)} ${f(ey, wy, .2)}L${f(wx, ex, .15)} ${f(wy, ey, .15)}`, an = Math.atan2(wy - ey, wx - ex), nx = -Math.sin(an) * 30, ny = Math.cos(an) * 30, cx = f(wx, ex, .14), cy = f(wy, ey, .14);
    armOut.setAttribute("d", D); arm.setAttribute("d", D); cuff.setAttribute("d", `M${cx + nx} ${cy + ny}L${cx - nx} ${cy - ny}`); hand.setAttribute("transform", `translate(${wx} ${wy}) rotate(${an * 180 / Math.PI + 90})`); whole.setAttribute("transform", `translate(${bx} ${y0})`);
    head.setAttribute("transform", `rotate(${between(-8, 8, (hx - bx - 40) / 36)} 0 -80)`); lean.setAttribute("transform", `rotate(${between(-2.4, 2.4, (hx - bx - 90) / 110)} 0 360)`); };
  const inked = strokes.filter(p => p.dataset.hot), finish = () => { for (const p of all) p.style.cssText = ""; for (const p of inked) p.classList.add("ik"); bx = END; [hx, hy] = REST; for (let i = 0; i < 40; i++) pose(0); };
  if (still || !strokes[0]?.getTotalLength) { if (strokes[0]?.getTotalLength) finish(); return () => {}; }
  const P = all.map(p => { const L = p.getTotalLength(); Object.assign(p.style, { strokeDasharray: L + 1, strokeDashoffset: L + 1, visibility: "hidden" }); return { p, L, m: marks.includes(p), a: p.getPointAtLength(0) }; });
  for (const p of inked) p.classList.remove("ik");
  let i = 0, writing = false, began = 0, clock = 0, last = 0, from = [hx, hy], dur = 600, raf = 0, seen = false, over = false;
  const frame = now => { raf = 0; const dt = last ? Math.min(40, now - last) : 0; last = now; clock += dt; const u = Math.min(1, (clock - began) / dur), o = P[i];
    if (!writing) { const to = o ? [o.a.x + 10, o.a.y + 46] : REST, e = ease(u); hx = from[0] + (to[0] - from[0]) * e; hy = from[1] + (to[1] - from[1]) * e;
      if (u === 1 && o) { writing = true; began = clock; dur = Math.max(60, o.L / (o.m ? .5 : 1.7)); o.p.style.visibility = "visible"; } }
    else { const e = ease(u), c = o.p.getPointAtLength(o.L * e); o.p.style.strokeDashoffset = (o.L + 1) * (1 - e); hx = c.x + 10; hy = c.y + 46;
      if (o.m) for (const p of inked) { const b = p.getBBox(); if (b.x + b.width / 2 < c.x && Math.abs(b.y + b.height / 2 - c.y) < 58) p.classList.add("ik"); }
      if (u === 1) { from = [hx, hy]; writing = false; began = clock; const n = P[++i]; dur = n ? between(50, 420, Math.hypot(n.a.x + 10 - hx, n.a.y + 46 - hy) * 1.1) : 900; } }
    vx += (((i >= P.length ? END : between(290, 530, hx - 96)) - bx) * .01 - vx * .2) * dt / 16; bx += vx * dt / 16 * 1.6; pose(Math.sin(clock / 1100) * 1.5);
    if (i >= P.length && !writing && clock - began > 3000 && Math.abs(vx) < .02) { over = true; stop(); return; } run(); };
  const run = () => { if (!raf && !over && seen && !document.hidden) raf = requestAnimationFrame(frame); }, stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; }, look = () => (document.hidden ? stop() : run());
  const eye = new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; if (seen) run(); else stop(); }); eye.observe(svg); document.addEventListener("visibilitychange", look); pose(0);
  return () => { over = true; stop(); eye.disconnect(); document.removeEventListener("visibilitychange", look); };
}
// fig: she is present, and the equation is written in front of the reader. n: how much of it stands (0 to 1). mark: hot, all or none. smear: half wiped away. draw, text: something else on the board.
export default function Board({ fig, n = 1, mark = "hot", smear, draw, text, size = 120, y = 300, broken, alt }) {
  const eq = useMemo(equation, []), ref = useRef(), still = useTier() === "reduced", marks = mark === "none" ? [] : eq[mark];
  useLayoutEffect(() => (fig ? write(ref.current, still) : undefined), [fig, still]);
  const hot = i => mark === "all" || (mark === "hot" && i >= eq.i && i < eq.j);
  return (<svg ref={ref} className="bd" viewBox="0 0 780 880" preserveAspectRatio="xMidYMax meet" {...(alt === "" ? { "aria-hidden": true } : { role: "img" })} aria-label={alt === "" ? undefined : alt || t("A senior engineer in a grey suit writes the Navier–Stokes equation on a blackboard and marks the term that makes it hard.")}>
    {marks.map(d => <path key={d} className="mkk" d={d} />)}<g>{eq.out.slice(0, Math.round(eq.out.length * n)).map((d, i) => <path key={i} className={hot(i) ? "ch ik" : "ch"} data-hot={hot(i) || undefined} d={d} />)}</g>
    {smear && <><path className="sm1" d={SMEAR} /><path className="sm2" d={SMEAR} /></>}{draw && DRAWN[draw].map(d => <path key={d} className="ch dr" d={d} />)}
    {text && <text className="kt" x="390" y={y} textAnchor="middle" fontSize={size}>{text}</text>}{fig ? <Woman /> : <Ledge broken={broken} />}</svg>);
}
