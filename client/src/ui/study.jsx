// The parts of a question, shared by a session, the mock test, the mistake book and the red sheet.
import { useEffect, useRef } from "react"; import { t } from "../lib/i18n.js"; import { belowBar } from "../lib/hooks.js"; import { CERTAINTY, answerText, judge, kindOf, letter, mark, signed } from "../lib/session.js"; import Md from "./Md.jsx";
// How sure, as the thickness of the mark, in pixels: guessing, fairly sure, certain.
export const THICK = [undefined, 9, 20, 50], px = n => (n ? { "--h": `${n}px` } : undefined);
const typing = e => e.target.closest?.("input,select,textarea,button,a,dialog") || e.target.isContentEditable;
// The answers to choose from: one, or several. Once it is marked, the right answer carries a mark as thick as the learner was sure, and a wrong choice is struck out; both are named in words.
export function Choices({ item, pick, onPick, done, level }) {
  const many = kindOf(item) === "msq", chosen = [pick].flat().filter(x => x != null), right = [item.answer].flat();
  const press = n => { if (!done) onPick(!many ? n : chosen.includes(n) ? chosen.filter(x => x !== n) : [...chosen, n].sort()); };
  return (<div className="ops" role="group" aria-label={many ? t("Choose every option that is right.") : t("Options")}>{many && !done && <p className="small">{t("Choose every option that is right.")}</p>}{item.options.map((o, n) => { const on = chosen.includes(n), is = done ? (right.includes(n) ? "right" : on ? "wrong" : "") : "";
    return (<button type="button" key={n} className={`op ${is}`.trim()} style={is === "right" ? px(THICK[level]) : undefined} aria-pressed={on} aria-disabled={done || undefined} onClick={() => press(n)}><span className="l" aria-hidden="true">{letter(n)}</span><span className="t"><Md inline>{o}</Md></span>{is && <b className="tg">{is === "right" ? t("Correct") : t("Your answer")}</b>}</button>); })}</div>);
}
export function AnswerBox({ item, pick, onPick, done, level }) {
  if (kindOf(item) !== "nat") return <Choices {...{ item, pick, onPick, done, level }} />;
  return (<div className="nat" data-mark={done ? (judge(item, pick) ? "right" : "wrong") : undefined} style={done ? px(THICK[level] || 100) : undefined}><label className="fd" htmlFor="nat">{item.unit ? t("Your answer, as a number in {unit}", { unit: item.unit }) : t("Your answer, as a number")}</label>
    <div><input id="nat" className="in" inputMode="decimal" autoComplete="off" readOnly={done} value={pick ?? ""} onChange={e => onPick(e.target.value.replace(/[^0-9.eE+-]/g, "").slice(0, 24))} />{item.unit && <span className="ser" aria-hidden="true">{item.unit}</span>}</div></div>);
}
// How sure, one button for each level. The surer, the thicker the mark. scored: the marks at stake are written under each. keys: 1, 2 and 3 choose too.
export function Sure({ value, onChange, disabled, scored, keys, by, describedBy }) {
  const fn = useRef(); fn.current = keys && !disabled ? onChange : null; useEffect(() => { const k = e => { if (["1", "2", "3"].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.("input:not([type=checkbox]),textarea,select,dialog")) fn.current?.(+e.key); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  return (<div className="sures" role="group" aria-labelledby={by} aria-describedby={describedBy}>{CERTAINTY.map(c => <button type="button" key={c.level} className="sure" style={px(THICK[c.level])} disabled={disabled} aria-pressed={value === undefined ? undefined : value === c.level} onClick={() => onChange(c.level)}>
  <span>{t(c.label)}{scored && <small>{t("Right {right}, wrong {wrong}", { right: signed(mark(c.level, true)), wrong: signed(mark(c.level, false)) })}</small>}</span></button>)}</div>);
}
// A sheet over an answer. What is under it is not on the page until the sheet is lifted, so that no eye, reader, search or selection can find it before. A press, a drag upwards or the space bar lifts it.
export function Sheet({ open, onLift, label, children }) {
  const all = useRef(); useEffect(() => { if (open) belowBar(all.current); }, [open]); // the answer is never opened under the menu bar
  const from = useRef(null), el = useRef(), lift = useRef(); lift.current = () => { if (!open) onLift(); };
  useEffect(() => { const k = e => { if (e.key !== " " || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || typing(e)) return; e.preventDefault(); lift.current(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  const move = e => { if (from.current == null || open) return; const d = Math.min(0, e.clientY - from.current); el.current.style.transform = `translateY(${d}px)`; if (d < -90) { end(); onLift(); } }, end = () => { from.current = null; if (el.current) el.current.style.transform = ""; };
  return (<div className="sheet" ref={all} data-open={open || undefined}><div className="sheet-a">{open && children}</div><button type="button" ref={el} className="sheet-c" tabIndex={open ? -1 : 0} aria-hidden={open || undefined} onClick={() => lift.current()} onPointerDown={e => { from.current = e.clientY; e.currentTarget.setPointerCapture?.(e.pointerId); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>{label}</button></div>);
}
// The question itself: long ones are set smaller, so that the answers stay on the screen.
// Why this one was chosen, from the rule on the server that chose it.
const WHY = { mistake: "Chosen because you got it wrong before.", sure: "Chosen because you were sure of it and it was wrong.", due: "Chosen because this card is due.", weak: "Chosen because its topic is one of your weakest.", unseen: "Chosen because you have not seen it yet.", oldest: "Chosen because it is among those you saw longest ago." };
export const Asked = ({ kicker, words, headRef, why, as: H = "h1" }) => (<><p className="ser q-k">{kicker}</p>{WHY[why] && <p className="small q-w">{t(WHY[why])}</p>}<H ref={headRef} tabIndex={-1} className="cap" data-long={words.length > 220 ? "2" : words.length > 90 ? "1" : undefined}><Md inline>{words}</Md></H></>);
export const KIND_WORDS = { mcq: "One answer.", msq: "Several answers.", nat: "A number." };
export const rightWords = item => (kindOf(item) === "mcq" ? <Md inline>{item.options[item.answer]}</Md> : answerText(item));
