import { Failed } from "./StateCard.jsx";
import { Children, cloneElement, isValidElement, useState } from "react";
import { api } from "../lib/api.js";
import { t } from "../lib/i18n.js";
import { useAsync, usePageHead } from "../lib/hooks.js";
import { Bar, Fail } from "./parts.jsx";
import { Count as CountUp, Skeleton, sz, useTier } from "./ui.jsx";
import { gapsLine, gapCostLine } from "../lib/session.js";

const Title = ({ children, m = 44, x = 120, style }) => <h1 ref={usePageHead()} tabIndex={-1} className="cap h1" style={{ ...sz(m, x), ...style }}>{children}</h1>;
const Empty = ({ title, text, actions }) => (<div className="stack" style={{ maxWidth: 560 }}><h2 className="lab acc">{title}</h2><p className="sub">{text}</p><div className="row">{actions}</div></div>);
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
// A progress bar that grows from its left edge to `v` percent.
function GrowBar({ v, label }) { const enter = useEnter(); return <Bar v={Math.max(0, Math.min(100, Number(v) || 0))} label={label} fill={{ transformOrigin: "0 50%", ...enter("pr-x") }} />; }
// Children that rise in turn. The list itself does not move, so a page's own entrance is not played twice. Each child must accept `style`.
function Stagger({ as: As = "div", children, style, ...p }) {
  const enter = useEnter(), still = !enter("ff-rise").animation;
  return <As {...p} style={still ? style : { animation: "none", ...style }}>{Children.toArray(children).map((c, i) => (isValidElement(c) ? cloneElement(c, { style: { ...c.props.style, ...enter("ff-rise", Math.min(i, KIT_MAX - 1) * KIT_STEP) } }) : c))}</As>;
}

export { GrowBar, Stagger, CountUp };
export { Title, Empty, Failed, Load, KIND, Chapters, Gaps };
