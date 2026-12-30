import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react"; import { countUp, motionTier, setReduced } from "../theme/fx.js"; import { t } from "../lib/i18n.js";
// The main button, a pill: a <button> by default, or a link when `href` is given.
export function Ticket({ children, href, busy, className = "", ...p }) {
  const cls = `tk ${className}`.trim();
  return href ? <a className={cls} href={href} {...p}>{children}</a> : <button type="button" className={cls} aria-busy={busy || undefined} disabled={p.disabled || busy} {...p}>{children}</button>;
}
// The stroke that covers the page between two pages (lib/nav.js), and the one that opens the landing page.
export const RUN = "M-120 40C380-40 1060-30 1520 70C1040 60 330 110-120 190C420 150 1080 170 1520 250C1000 240 380 290-120 370C400 330 1060 350 1520 430C1020 420 360 470-120 550C420 510 1060 530 1520 610C1000 600 380 650-120 730C420 690 1060 710 1520 800C1000 790 400 830-120 860";
export const Wipe = () => <svg className="wipe" viewBox="0 0 1400 840" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d={RUN} /></svg>;
export const Flag = ({ tone = "", className = "", children, ...p }) => <span className={`fl ${tone} ${className}`.trim()} {...p}>{children}</span>;
export const Cross = () => (<svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3 L11 11 M11 3 L3 11" fill="none" stroke="var(--paper)" strokeWidth="2.4" strokeLinecap="round" /></svg>);
export const Tick = () => (<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7.5 L5.5 11 L12 3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>);
export const sz = (m, x) => ({ "--m": m, "--x": x }); // page-title size: the smallest (phone) and the largest (laptop), in pixels
// A sentence with formatted parts in it: the sentence is translated whole, then each {name} is replaced by its element.
export const Rich = ({ text, parts }) => text.split(/\{(\w+)\}/).map((x, i) => <Fragment key={i}>{i % 2 ? parts[x] : x}</Fragment>);
// A short label stamped onto the page: it lands with a small overshoot. Used for a confirmed rating and for a finished upload.
export const Stamp = ({ tone = "", children, ...p }) => <span className={`stamp ${tone}`.trim()} {...p}>{children}</span>;
// A number that counts up when it appears. The final value is in the markup, and the count starts before the first paint, so there is no flash;
// with reduced motion the final value simply stands.
export function Count({ n, format = v => String(Math.round(v)) }) {
  const ref = useRef();
  useLayoutEffect(() => countUp(ref.current, n, { format }), [n]);
  return <span ref={ref} className="cnt">{format(Number.isFinite(Number(n)) ? Number(n) : 0)}</span>;
}
// The tier in use, kept up to date when the setting here or on the device changes.
export function useTier() {
  const [tier, set] = useState(motionTier);
  useEffect(() => { const f = () => set(motionTier()), m = matchMedia("(prefers-reduced-motion: reduce)"); addEventListener("ff-prefs", f); m.addEventListener?.("change", f); return () => { removeEventListener("ff-prefs", f); m.removeEventListener?.("change", f); }; }, []);
  return tier;
}
export const MotionToggle = () => { const on = useTier() === "reduced"; return <label className="row rm"><input type="checkbox" checked={on} onChange={e => setReduced(e.target.checked)} />{t("Reduce motion")}</label>; };
// Loading: grey bars with a light band passing over them, in place of a line of text. The words stay for screen readers.
export const Skeleton = ({ label = t("Loading…") }) => <div role="status" aria-busy="true" className="skel"><span className="sr">{label}</span><i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" /></div>;
// The strokes that cross out a finished card.
const SCRATCH = "M-20 60C120 10 300 20 420 70C260 80 90 110-20 170C120 130 290 150 420 200C260 200 110 240-20 300C130 260 280 280 420 330C260 330 100 370-20 430C130 390 290 410 420 460C280 460 120 490-20 520";
export const Scratch = () => <svg className="xo" viewBox="0 0 400 540" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d={SCRATCH} /></svg>;
