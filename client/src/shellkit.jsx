import { useState } from "react";
import { api } from "./api.js";
import { t } from "./i18n.js";
import { useAsync } from "./hooks.js";
import { Fail } from "./parts.jsx";
import { Skeleton, sz } from "./ui.jsx";
import { gapsLine, gapCostLine } from "./session.js";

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

export { Title, Empty, Failed, Load, KIND, Chapters, Gaps };
