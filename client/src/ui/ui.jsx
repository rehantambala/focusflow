import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react"; import { countUp, motionTier, setReduced } from "../theme/fx.js"; import { t } from "../lib/i18n.js";
// Shared building blocks: the ticket button, the flag, the arrow.
export const Arrow = () => (<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 9 H14 M10 4 L15 9 L10 14" fill="none" stroke="#FBFAF4" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>);
// A ticket button is a <button> by default, or a link when `href` is given.
// `done` swaps the arrow for a tick that is stamped on (see .stamped in style.css).
export function Ticket({ children, href, busy, done, className = "", ...p }) {
  const inner = <><span>{children}</span><span className="st">{done ? <span className="stamped"><Tick /></span> : <Arrow />}</span></>;
  return href ? <a className={"tk " + className} href={href} {...p}>{inner}</a>
    : <button type="button" className={"tk " + className} aria-busy={busy || undefined} disabled={p.disabled || busy} {...p}>{inner}</button>;
}
export const Flag = ({ tone = "", className = "", children, ...p }) => <span className={`fl ${tone} ${className}`.trim()} {...p}>{children}</span>;
export const Cross = () => (<svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3 L11 11 M11 3 L3 11" fill="none" stroke="#FBFAF4" strokeWidth="2.4" strokeLinecap="round" /></svg>);
export const Tick = () => (<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7.5 L5.5 11 L12 3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>);
export const sz = (m, x) => ({ "--m": m, "--x": x }); // page-title size: the smallest (phone) and the largest (laptop), in pixels
// A sentence with formatted parts in it: the sentence is translated whole, then each {name} is replaced by its element.
export const Rich = ({ text, parts }) => text.split(/\{(\w+)\}/).map((x, i) => <Fragment key={i}>{i % 2 ? parts[x] : x}</Fragment>);
// A short label stamped onto the page: it lands with a small overshoot. Used for a confirmed rating and for a finished upload.
export const Stamp = ({ tone = "", children, ...p }) => <span className={`stamp ${tone}`.trim()} {...p}>{children}</span>;
// The stamp at the end of a review: it comes down, presses two pixels into the page and settles.
export const InkStamp = ({ children }) => <div className="ink"><span>{children}</span></div>;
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

// A ring filled to a percentage. It is drawn once and swept into view with a clip, so nothing is laid out again while it moves.
export const Ring = ({ pct, children }) => (<div className="ring"><span className="ring-arc" aria-hidden="true" style={{ "--p": Math.max(0, Math.min(100, pct)) }} /><span className="ring-in">{children}</span></div>);

