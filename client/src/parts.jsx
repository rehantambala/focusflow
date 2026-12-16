import { useEffect, useRef } from "react";
import { t } from "./i18n.js"; import { kindOf, CERTAINTY, letter, signed, mark } from "./session.js";
import Md from "./Md.jsx";
export const Fail = ({ m, retry }) => (<div role="alert" className="note error"><strong>{t("Problem")}:</strong> {m}{retry && <> <button type="button" className="lk" onClick={retry}>{t("Try again")}</button></>}</div>);
export const Bar = ({ v, label }) => (<div className="bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin="0" aria-valuemax="100"><i style={{ width: `${v}%` }} /></div>);
// One block per question, so progress can be counted at a glance: done, current, to come.
export const Strip = ({ n, total, label }) => (<div className="strip" role="img" aria-label={label}>{Array.from({ length: total }, (_, i) => <i key={i} className={i < n ? "d" : i === n ? "n" : ""} />)}</div>);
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
    <div className="row"><button type="button" className="lk" onClick={onCancel}>{cancel}</button><div style={{ flex: "1 1 220px" }}><button type="button" className={"tk" + (danger ? " danger" : "")} disabled={busy} onClick={onConfirm}><span>{confirm}</span><span className="st"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 9 H14 M10 4 L15 9 L10 14" fill="none" stroke="#FBFAF4" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span></button></div></div></dialog>);
}
