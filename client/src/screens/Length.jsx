import { useState } from "react";
import { t, tn } from "../lib/i18n.js";
import { Ticket } from "../ui/ui.jsx";
import { LENGTHS, sessionShape } from "../lib/session.js";
import { Title } from "../ui/shellkit.jsx";

/* ---------- How long today? ---------- */
function Length() {
  const [min, setMin] = useState(LENGTHS.includes(+localStorage.getItem("ff.minutes")) ? +localStorage.getItem("ff.minutes") : 25), [low, setLow] = useState(localStorage.getItem("ff.mode") === "recall");
  const save = () => { localStorage.setItem("ff.minutes", min); localStorage.setItem("ff.mode", low ? "recall" : "both"); };
  const NOTE = { 10: t("A short session"), 25: t("Your usual session"), 40: t("Longer, with more mixed questions") };
  return (<form className="cols" style={{ "--a": "5fr", "--b": "6fr", "--gap": "80px" }} onSubmit={e => e.preventDefault()}><section><Title m={44} x={96}>{t("How long today?")}</Title>
    <p className="sub" style={{ marginTop: 16, maxWidth: 430 }}>{t("The session shortens to fit. Anything left over waits for another day, and nothing is counted as missed.")}</p></section>
    <section style={{ paddingTop: 20 }}><div className="ops" role="group" aria-label={t("Session length")}>{LENGTHS.map(m => { const sh = sessionShape(m, low ? "recall" : "both");
      return <button type="button" key={m} className="op big" aria-pressed={min === m} onClick={() => setMin(m)}><b className="l">{m}</b><span className="t"><b>{t("minutes")}</b> <span className="small">{t(sh.questions ? "{note}: up to {cards} and {questions}" : "{note}: up to {cards}", { note: NOTE[m] || t("A medium session"), cards: tn(sh.cards, "{n} card", "{n} cards"), questions: tn(sh.questions, "{n} question", "{n} questions") })}</span></span></button>; })}</div>
      <div className="rule acc" style={{ marginTop: 14, paddingTop: 8 }}><h2 className="lab acc" style={{ fontSize: "1.25rem" }}>{t("Low energy")}</h2>
        <button type="button" className="op" aria-pressed={low} style={{ borderBottom: 0 }} onClick={() => setLow(!low)}><span className="t">{t("Review only: no new questions")}</span></button>
        <p className="small">{t("Cards due today only. Nothing is marked as missed.")}</p></div>
      <div className="tk-wrap" style={{ marginTop: 22 }}><Ticket href={`#app/session?minutes=${min}&mode=${low ? "recall" : "both"}`} onClick={save}>{t("Begin session")}</Ticket></div></section></form>);
}

export default Length;
