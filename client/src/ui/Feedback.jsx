import { useState } from "react";
import { t } from "../lib/i18n.js"; import { Marks, Options } from "./parts.jsx"; import { Cross, Rich, Ticket, sz } from "./ui.jsx";
import { answerText, judge, kindOf, ERROR_TYPES, letter, verdictFlag } from "../lib/session.js";
import Md from "./Md.jsx"; import Source from "./Source.jsx";
import { api } from "../lib/api.js";

// Shown after a locked-in answer in the mock test (practice has its own screens, Practice.jsx). It states the verdict with the certainty, gives the answer and the reason,
// and offers three things the learner may use or skip: an error type, a comparison of two methods, and one sentence about what they assumed.
// A question that is wrong or unclear can be reported. Two reports leave it out of new tests.
export function ReportQuestion({ item }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState(""), [said, setSaid] = useState("");
  async function send(e) { e.preventDefault(); if (!reason.trim()) return;
    try { const out = await api("/report", { method: "POST", json: { deck: item.deck, i: item.i, reason } });
      setSaid(out.hidden ? t("Reported. This question will not appear in new tests.") : t("Reported. Thank you.")); setOpen(false); }
    catch (x) { setSaid(x.message); } }
  return (<div style={{ marginTop: 22 }}>{!open ? <button type="button" className="lk" onClick={() => { setOpen(true); setSaid(""); }}>{t("Report this question")}</button>
    : <form className="field" onSubmit={send}><label className="fd" htmlFor="why-wrong">{t("What is wrong with it?")}</label><input id="why-wrong" className="in" value={reason} maxLength={300} onChange={e => setReason(e.target.value)} autoFocus />
        <div className="row" style={{ gap: "0 24px" }}><button type="submit" className="lk" disabled={!reason.trim()}>{t("Send report")}</button><button type="button" className="lk" onClick={() => setOpen(false)}>{t("Cancel")}</button></div></form>}
    <p className="small" role="status">{said}</p></div>);
}
export default function Feedback({ item, pick, level, n, total, last, headRef, onType, onContinue, finishLabel = t("Finish session") }) {
  const [near, setNear] = useState(null), [etype, setEtype] = useState(null), [why, setWhy] = useState(""), [busy, setBusy] = useState(false);
  const right = judge(item, pick);
  const choose = id => { setEtype(id); onType(id); };
  return (<div className="cols" style={{ "--a": "6fr", "--b": "6fr", "--gap": "72px" }}><section>
    <div className="row" style={{ gap: 20 }}><span className={"fl" + (right ? " slate" : " err")} role="status">{right ? "✓ " : <Cross />}{verdictFlag(level, right)}</span><span className="N" style={{ fontSize: "2.25rem", lineHeight: 1 }}>{n + 1} / {total}</span></div>
    <h1 ref={headRef} tabIndex={-1} className="H h1" style={{ ...sz(40, 72), marginTop: 14, lineHeight: .95 }}>{t("Answer")}: {answerText(item)}</h1>
    <p className="sub" style={{ marginTop: 16, fontSize: "1.25rem", maxWidth: 600 }}><strong>{right ? t("You chose {answer}, and it is right.", { answer: answerText(item, pick) }) : kindOf(item) === "mcq" ? <Rich text={t("You chose {letter}, {option}.")} parts={{ letter: letter(pick), option: <Md inline>{item.options[pick]}</Md> }} /> : t("You answered {answer}.", { answer: answerText(item, pick) })}</strong> <Md inline>{item.explanation}</Md></p>
    <Source src={item.src} />
    <p className="small" style={{ marginTop: 8 }}><Marks level={level} right={right} /></p>
    <div style={{ marginTop: 18, maxWidth: 640 }}>{kindOf(item) !== "nat" && <Options options={item.options} answer={item.answer} pick={pick} reveal />}</div>
    {!right && <div className="errt" style={{ marginTop: 22 }} role="group" aria-label={t("What went wrong?")}><div className="N" style={{ fontSize: "1.125rem", letterSpacing: ".06em", fontWeight: 700, color: "var(--accent)" }}>{t("What went wrong?")}</div>
      <div className="row" style={{ gap: "0 24px" }}>{ERROR_TYPES.map(e => <button type="button" key={e.id} className="lk" aria-pressed={etype === e.id} style={etype === e.id ? { fontWeight: 700 } : undefined} onClick={() => choose(e.id)}>{etype === e.id ? "✓ " : ""}{t(e.label)}</button>)}</div>
      <p className="small" style={{ marginTop: 4 }} role="status">{etype ? `${t(ERROR_TYPES.find(e => e.id === etype).note)} ${t("Saved with this answer.")}` : t("Optional. Only you can say which it was.")}</p></div>}
    {item.deck && <ReportQuestion item={item} />}</section>
    <section style={{ paddingTop: 8 }}>
      {item.approaches?.length > 1 && <><h2 className="N" style={{ fontSize: "1.625rem", letterSpacing: ".06em", fontWeight: 700 }}>{t("Compare two methods")}</h2>
        <div className="cmp">{item.approaches.slice(0, 2).map((a, k) => (<div key={k}><div className="N big">{letter(k)}</div><div className="nm"><Md inline>{a.label}</Md></div><div className="small" style={{ marginTop: 4 }}><Md inline>{a.summary}</Md></div>
          {near === null ? <button type="button" className="lk" onClick={() => setNear(k)}>{t("Use {letter}", { letter: letter(k) })}</button> : <p className="small" style={{ marginTop: 6 }}><strong>{near === k ? `${t("You used this.")} ` : ""}{a.correct ? "✓ " : "✕ "}{a.correct ? t("Correct approach") : t("Common wrong approach")}</strong></p>}</div>))}</div></>}
      <div className="field" style={{ marginTop: 30 }}><label className="fd" htmlFor="rf" style={{ fontSize: "1.0625rem" }}>{t("One sentence: what did you assume?")}</label><input id="rf" className="in" value={why} onChange={e => setWhy(e.target.value)} placeholder={t("I assumed that…")} maxLength={400} /><span className="help">{t("Optional. You may continue without writing it.")}</span></div>
      <div className="tk-wrap" style={{ marginTop: 30 }}><Ticket busy={busy} onClick={async () => { setBusy(true); await onContinue(why.trim()); setBusy(false); }}>{last ? finishLabel : t("Save and continue")}</Ticket></div></section></div>);
}
