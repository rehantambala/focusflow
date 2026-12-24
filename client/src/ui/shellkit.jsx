import { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { t } from "../lib/i18n.js";
import { useAsync } from "../lib/hooks.js";
import { Bar, Fail } from "./parts.jsx";
import { Arrow, Count as CountUp, Skeleton, Ticket as TicketButton, sz, useTier } from "./ui.jsx";
import { gapsLine, gapCostLine } from "../lib/session.js";

const Title = ({ children, m = 44, x = 120, style }) => <h1 className="H h1" style={{ ...sz(m, x), ...style }}>{children}</h1>;
const Empty = ({ title, text, actions }) => (<div className="stack" style={{ maxWidth: 560 }}><h2 className="lab acc">{title}</h2><p className="sub">{text}</p><div className="row">{actions}</div></div>);
// A page that could not load still says which page it is, and offers another try.
const Failed = ({ title, s }) => <><Title>{title}</Title><div style={{ marginTop: 20 }}><Fail m={s.error} retry={s.retry} /></div></>;
const Load = ({ children }) => <Skeleton label={children} />;
const KIND = { cards: "Review cards", test: "Mock test", read: "Read your notes" };
// A file too long to read in one go: the learner says which parts matter.
function Chapters({ deck, onSent, onError }) {
  const [chosen, setChosen] = useState([]), [busy, setBusy] = useState(false);
  async function go() { setBusy(true); try { await api(`/decks/${deck._id}/process`, { method: "POST", json: { chapters: chosen } }); onSent(); } catch (e) { onError(e.message); } setBusy(false); }
  return <fieldset style={{ border: 0, padding: 0, margin: "8px 0" }}><legend className="small">{t("This file is too long to read in one go. Choose the chapters you need first.")}</legend>
    <div style={{ maxHeight: 260, overflowY: "auto", marginTop: 6 }}>{deck.chapters.map((c, i) => <label key={i} className="small" style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 44 }}>
      <input type="checkbox" checked={chosen.includes(i)} onChange={e => setChosen(e.target.checked ? [...chosen, i] : chosen.filter(x => x !== i))} />
      <span>{c.title} <span className="num">({c.from === c.to ? c.from : t("{from} to {to}", { from: c.from, to: c.to })})</span></span></label>)}</div>
    <button type="button" className="lk" disabled={!chosen.length || busy} onClick={go} style={{ opacity: chosen.length ? 1 : .5 }}>{t("Read the chosen chapters")}</button></fieldset>;
}

// The pages of a file that were not read, and what reading only those would cost. Nothing is sent until the learner confirms.
function Gaps({ deck, onSent, onError, onCancel }) {
  const gaps = useAsync(() => api(`/decks/${deck._id}/gaps`), [deck._id]), [busy, setBusy] = useState(false);
  async function go() { setBusy(true); try { await api(`/decks/${deck._id}/retry`, { method: "POST", json: {} }); onSent(); } catch (e) { onError(e.message); } setBusy(false); }
  if (gaps.loading) return <Load>{t("Loading…")}</Load>; if (gaps.error) return <Fail m={gaps.error} />;
  return <div role="group" style={{ margin: "6px 0" }}><div className="small">{gapsLine(gaps.data)}</div><div className="small">{gapCostLine(gaps.data)}</div>
    <button type="button" className="lk" disabled={busy} onClick={go}>{t("Read these pages now")}</button>{" "}<button type="button" className="lk" onClick={onCancel}>{t("Cancel")}</button></div>;
}

/* ---------- The shared motion kit: see docs/UI_DIRECTION.md. It uses the classes and keyframes already in style.css. ---------- */
export const KIT_STEP = 40, KIT_MAX = 10; // ms between neighbours; from the tenth item on, everything arrives together
// One entrance from style.css, or nothing at all when motion is reduced.
const useEnter = () => { const still = useTier() === "reduced"; return (name, delay = 0) => (still ? {} : { animation: `${name} var(--d-base) var(--e-out) ${delay}ms backwards` }); };
// The ticket card: the body, a dotted divider with its two notches, and the stub. The ticket button in ui.jsx is a different thing.
const TicketCard = ({ stub, children, style, ...p }) => (<section {...p} className="sess" style={stub ? style : { gridTemplateColumns: "minmax(0,1fr)", ...style }}><div className="sess-main">{children}</div>{stub && <div className="sess-why">{stub}</div>}</section>);
// The ticket button, amber under the pointer or keyboard focus. Both states are in style.css, under .tk-stub.
const StubButton = p => <div className="tk-wrap tk-stub"><TicketButton {...p} /></div>;
// One choice from a list. The chosen row is wiped in amber from the left. `disabled` dims the options and never the heading, which says what to do.
function WipeChoice({ label, options, value, onChange, disabled }) {
  const id = useId();
  return (<div className="pr"><h2 className="lab acc" id={id}>{label}</h2><div className="ops" role="group" aria-labelledby={id}>{options.map(o => (<button type="button" key={o.id} className="op" disabled={disabled} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
    {o.mark != null && <b className="l">{o.mark}</b>}<span className="t">{o.label}{o.note && <> <span className="small num">{o.note}</span></>}</span></button>))}</div></div>);
}
// A progress bar that grows from its left edge to `v` percent.
function GrowBar({ v, label }) { const enter = useEnter(); return <Bar v={Math.max(0, Math.min(100, Number(v) || 0))} label={label} fill={{ transformOrigin: "0 50%", ...enter("pr-x") }} />; }
// Children that rise in turn. The list itself does not move, so a page's own entrance is not played twice. Each child must accept `style`.
function Stagger({ as: As = "div", children, style, ...p }) {
  const enter = useEnter(), still = !enter("ff-rise").animation;
  return <As {...p} style={still ? style : { animation: "none", ...style }}>{Children.toArray(children).map((c, i) => (isValidElement(c) ? cloneElement(c, { style: { ...c.props.style, ...enter("ff-rise", Math.min(i, KIT_MAX - 1) * KIT_STEP) } }) : c))}</As>;
}

// A ticket button for work that takes time. `onClick` returns a promise. While it runs the width is held and the arrow is a spinner; then a tick, or one shake
// and `error` as an alert. All words come from the caller. It is not `disabled` while busy, so keyboard focus stays on it; a second press does nothing.
const AS_DONE = 1200; // ms the tick stays before the button is ready again
const AS_ICON = { busy: <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 2 A7 7 0 1 1 2 9" fill="none" strokeWidth="2.4" strokeLinecap="round" /></svg>,
  success: <svg className="as-tick" width="18" height="18" viewBox="0 0 14 14" aria-hidden="true"><path pathLength="1" d="M2 7.5 L5.5 11 L12 3" fill="none" strokeWidth="2" /></svg> };
function AsyncButton({ onClick, children, busyLabel, doneLabel, error, className = "", style, ...p }) {
  const [state, setState] = useState("idle"), [width, setWidth] = useState(), still = useTier() === "reduced", live = useRef(true), timer = useRef();
  useEffect(() => { live.current = true; return () => { live.current = false; clearTimeout(timer.current); }; }, []);
  const label = { busy: busyLabel, success: doneLabel }[state] ?? children;
  async function go(e) {
    if (state === "busy" || state === "success") return;
    setWidth(e.currentTarget.offsetWidth); setState("busy"); let next = "success";
    try { await onClick(e); } catch { next = "error"; }
    if (!live.current) return;
    setWidth(undefined); setState(next); if (next === "success") timer.current = setTimeout(() => setState("idle"), AS_DONE);
  }
  return (<div className="tk-wrap"><button type="button" {...p} className={`tk tk-async ${className}`.trim()} data-state={state} aria-busy={state === "busy" || undefined} onClick={go} style={width ? { ...style, width } : style}>
    <span>{label}</span><span className="st">{(!still && AS_ICON[state]) || <Arrow />}</span></button>
    <span className="sr" role="status">{state === "success" ? doneLabel : ""}</span><div role="alert" className="small">{state === "error" ? error : ""}</div></div>);
}

export { AsyncButton, TicketCard, StubButton, WipeChoice, GrowBar, Stagger, CountUp };
export { Title, Empty, Failed, Load, KIND, Chapters, Gaps };
