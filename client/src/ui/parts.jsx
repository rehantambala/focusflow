import { useEffect, useLayoutEffect, useRef } from "react"; import { DUR, EASE } from "../theme/fx.js"; import { held, swiped } from "../theme/motion.js"; import { isStill } from "../lib/nav.js";
import { t } from "../lib/i18n.js"; import { kindOf, CERTAINTY, letter, signed, mark } from "../lib/session.js";
import Md from "./Md.jsx";
export const Fail = ({ m, retry }) => (<div role="alert" className="note error"><strong>{t("Problem")}:</strong> {m}{retry && <> <button type="button" className="lk" onClick={retry}>{t("Try again")}</button></>}</div>);
export const Bar = ({ v, label, fill }) => (<div className="bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin="0" aria-valuemax="100"><i style={{ width: `${v}%`, ...fill }} /></div>);
// One block per question, so progress can be counted at a glance: done, current, to come.
export const Strip = ({ n, total, label }) => (<div className="strip" role="img" aria-label={label}>{Array.from({ length: total }, (_, i) => <i key={i} className={i < n ? "d" : i === n ? "n" : ""} />)}</div>);
// The flashcard. A change of `side` turns it over; a light follows the pointer; with `onSwipe`, a finger or a pen can take it to the right (1) or the
// left (-1). A mouse is left alone, so that text can still be selected, and the rating buttons do the same work for everyone. With motion reduced the
// card still follows the finger, and nothing else moves.
export function Flashcard({ side, onSwipe, right, left, children }) {
  const ref = useRef(), drag = useRef(null), shown = useRef(side), P = "perspective(1000px) ";
  useLayoutEffect(() => { if (shown.current === side) return; shown.current = side; ref.current.getAnimations?.().forEach(a => a.cancel()); if (side === "back" && !isStill()) ref.current.animate?.([{ transform: P + "rotateY(88deg)" }, { transform: P + "rotateY(0deg)" }], { duration: DUR.fast, easing: EASE.spring }); }, [side]);
  const set = (x, w = 1) => { const s = ref.current.style; s.transform = x ? `translateX(${x.toFixed(1)}px) rotate(${(x / w * 7).toFixed(2)}deg)` : ""; s.setProperty("--right", Math.max(0, Math.min(1, x / w * 3)).toFixed(2)); s.setProperty("--left", Math.max(0, Math.min(1, -x / w * 3)).toFixed(2)); };
  const move = e => { const r = e.currentTarget.getBoundingClientRect(), d = drag.current;
    if (!d || !d.on) { e.currentTarget.style.setProperty("--sx", `${Math.round(e.clientX - r.left)}px`); e.currentTarget.style.setProperty("--sy", `${Math.round(e.clientY - r.top)}px`); }
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.3) return; d.on = true; e.currentTarget.setPointerCapture(e.pointerId); }
    d.seen.push([e.timeStamp, e.clientX]); while (d.seen.length > 2 && e.timeStamp - d.seen[0][0] > 90) d.seen.shift();
    d.at = held(dx, d.w * .45, 70); set(d.at, d.w); };
  const down = e => { if (!onSwipe || !e.isPrimary || e.pointerType === "mouse") return; drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, w: e.currentTarget.offsetWidth, at: 0, on: false, seen: [[e.timeStamp, e.clientX]] }; };
  const back = from => { const el = ref.current; if (!el) return; set(0); if (!isStill()) el.animate?.([{ transform: from }, { transform: "none" }], { duration: DUR.base, easing: EASE.spring }); };
  const up = async (e, cancelled) => { const d = drag.current; drag.current = null; if (!d?.on) return;
    const el = ref.current, from = el.style.transform, [t0, x0] = d.seen[0], [t1, x1] = d.seen.at(-1), v = t1 > t0 && e.timeStamp - t1 < 90 ? (x1 - x0) / (t1 - t0) : 0, way = cancelled ? 0 : swiped(d.at, v, d.w);
    if (!way) return back(from);
    if (!isStill() && el.animate) { const out = `translateX(${way * innerWidth}px) rotate(${way * 14}deg)`; await el.animate([{ transform: from }, { transform: out }], { duration: DUR.fast, easing: EASE.out, fill: "forwards" }).finished.catch(() => {}); }
    await onSwipe(way); el.getAnimations?.().forEach(a => a.cancel()); if (ref.current === el) set(0); }; // when the rating was not saved, the same card is back in its place
  return (<div className="clip-x"><div className="fc" ref={ref} data-side={side} data-swipe={onSwipe ? "1" : undefined} onPointerDown={down} onPointerMove={move} onPointerUp={e => up(e)} onPointerCancel={e => up(e, true)}>
    {children}<i className="sheen" aria-hidden="true" />{onSwipe && <><span className="fc-tag r" aria-hidden="true">{right}</span><span className="fc-tag l" aria-hidden="true">{left}</span></>}</div></div>);
}
// Takes the card to its edge, ready for the other side. It resolves at once when motion is reduced.
export const edgeOn = async () => { const el = document.querySelector(".fc"); if (!el?.animate || isStill()) return; await el.animate([{ transform: "perspective(1000px) rotateY(0deg)" }, { transform: "perspective(1000px) rotateY(-88deg)" }], { duration: DUR.base - DUR.fast, easing: "linear", fill: "forwards" }).finished.catch(() => {}); };

// Three levels of certainty, drawn as a ruler. A tap locks the answer in. Keys 1, 2 and 3 also choose.
export function Certainty({ value, onChange, onSkip, scored, groupRef, hint }) {
  const fn = useRef(onChange); fn.current = onChange;
  useEffect(() => { const k = e => { if (!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && ["1", "2", "3"].includes(e.key)) fn.current(+e.key); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  return (<fieldset className="cert" ref={groupRef} tabIndex={-1}><legend>{t("How sure are you?")}</legend>
    <div className="rl" role="group" aria-label={t("How sure are you?")}>{CERTAINTY.map(c => (
      <button type="button" key={c.level} aria-pressed={value === c.level} onClick={() => onChange(c.level)}><span className="nu">{c.level}</span><span className="nm lb">{t(c.label)}</span></button>))}</div>
    <p className="small" style={{ marginTop: 14 }}>{hint}</p>
    {onSkip && <p style={{ marginTop: 8 }}><button type="button" className="lk" onClick={onSkip}>{t("Skip this")}</button></p>}
    <p className="help" style={{ marginTop: 6 }}>{scored ? t("Right scores 1, 2 or 3 by your choice. Wrong scores 0, −2 or −6. Keys 1, 2 and 3 also choose.") : t("Be honest: it decides how soon the card returns. Keys 1, 2 and 3 also choose.")}</p></fieldset>);
}
export function Options({ options, answer, pick, reveal, onPick }) {
  if (!reveal) return (<div className="ops" role="group" aria-label={t("Options")}>{options.map((o, n) =>
    <button type="button" key={n} className="op" aria-pressed={pick === n} onClick={() => onPick(n)}><b className="l">{letter(n)}</b><span className="t"><Md inline>{o}</Md></span></button>)}</div>);
  return (<ul className="ops">{options.map((o, n) => (<li key={n} className={"op" + ([answer].flat().includes(n) ? " right" : [pick].flat().includes(n) ? " wrong" : "")}>
    <b className="l">{letter(n)}</b><span className="t"><Md inline>{o}</Md></span>{[answer].flat().includes(n) && <b className="tg"><svg className="tickdraw" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7.5 L5.5 11 L12 3" pathLength="1" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg> {t("Correct answer")}</b>}{[pick].flat().includes(n) && ![answer].flat().includes(n) && <b className="tg">{"✕"} {t("Your answer")}</b>}</li>))}</ul>);
}
// The way to answer: buttons for one option, tick boxes for several, a box for a number.
export function Answer({ q, pick, onPick }) {
  if (kindOf(q) === "nat") return (<div className="field" style={{ maxWidth: 360 }}><label className="fd" htmlFor="nat">{q.unit ? t("Your answer, as a number in {unit}", { unit: q.unit }) : t("Your answer, as a number")}</label>
    <input id="nat" className="in" inputMode="decimal" autoComplete="off" value={pick ?? ""} onChange={e => onPick(e.target.value.replace(/[^0-9.eE+-]/g, "").slice(0, 24))} /></div>);
  if (kindOf(q) === "msq") { const chosen = Array.isArray(pick) ? pick : [];
    return (<fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="small">{t("Choose every option that is right.")}</legend><div className="ops">{q.options.map((o, n) =>
      <label key={n} className="op" style={{ cursor: "pointer" }} aria-checked={chosen.includes(n)}><input type="checkbox" checked={chosen.includes(n)} onChange={() => onPick(chosen.includes(n) ? chosen.filter(x => x !== n) : [...chosen, n].sort())} style={{ width: 22, height: 22, flex: "none" }} /><b className="l">{letter(n)}</b><span className="t"><Md inline>{o}</Md></span></label>)}</div></fieldset>); }
  return <Options options={q.options} pick={pick} onPick={onPick} />;
}
export const Marks = ({ level, right }) => <span className="num">{signed(mark(level, right))} {t("marks")}</span>;
export function Dialog({ open, title, children, confirm, cancel = t("Cancel"), danger, onConfirm, onCancel, busy }) {
  const ref = useRef();
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (<dialog ref={ref} aria-labelledby="dlg-title" onCancel={e => { e.preventDefault(); onCancel(); }}><h2 id="dlg-title" className="H">{title}</h2>{children}
    <div className="row"><button type="button" className="lk" onClick={onCancel}>{cancel}</button><div style={{ flex: "1 1 220px" }}><button type="button" className={"tk" + (danger ? " danger" : "")} disabled={busy} onClick={onConfirm}><span>{confirm}</span><span className="st"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 9 H14 M10 4 L15 9 L10 14" fill="none" stroke="var(--paper)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span></button></div></div></dialog>);
}
