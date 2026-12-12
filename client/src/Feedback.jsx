import { useState } from "react";
import { t } from "./i18n.js"; import { Marks, Options } from "./parts.jsx"; import { Cross, Ticket, sz } from "./ui.jsx";
import { answerText, judge, kindOf, ERROR_TYPES, letter, suggestError, verdictFlag } from "./session.js";
import Md from "./Md.jsx"; import Source from "./Source.jsx";

// Shown after a locked-in answer, in practice and in the mock test. It states the verdict with the certainty, gives the answer and the reason,
// and offers three things the learner may use or skip: an error type, a comparison of two methods, and one sentence about what they assumed.
export default function Feedback({ item, pick, level, n, total, last, headRef, onType, onContinue, finishLabel = "Finish session" }) {
  const [near, setNear] = useState(null), [etype, setEtype] = useState(null), [changing, setChanging] = useState(false), [why, setWhy] = useState(""), [busy, setBusy] = useState(false);
  const right = judge(item, pick), sug = suggestError(level, right), shown = ERROR_TYPES.find(e => e.id === (etype || sug));
  const choose = id => { setEtype(id); setChanging(false); onType(id); };
  return (<div className="cols" style={{ "--a": "6fr", "--b": "6fr", "--gap": "72px" }}><section>
    <div className="row" style={{ gap: 20 }}><span className={"fl" + (right ? " teal" : " err")} role="status">{right ? "✓ " : <Cross />}{verdictFlag(level, right)}</span><span className="N" style={{ fontSize: "2.25rem", lineHeight: 1 }}>{n + 1} / {total}</span></div>
    <h1 ref={headRef} tabIndex={-1} className="H h1" style={{ ...sz(40, 72), marginTop: 14, lineHeight: .95 }}>{t("Answer")}: {answerText(item)}</h1>
    <p className="sub" style={{ marginTop: 16, fontSize: "1.25rem", maxWidth: 600 }}><strong>{right ? `You chose ${answerText(item, pick)}, and it is right.` : kindOf(item) === "mcq" ? <>You chose {letter(pick)}, <Md inline>{item.options[pick]}</Md>.</> : `You answered ${answerText(item, pick)}.`}</strong> <Md inline>{item.explanation}</Md></p>
    <Source src={item.src} />
    <p className="small" style={{ marginTop: 8 }}><Marks level={level} right={right} /></p>
    <div style={{ marginTop: 18, maxWidth: 640 }}>{kindOf(item) !== "nat" && <Options options={item.options} answer={item.answer} pick={pick} reveal />}</div>
    {!right && <div className="errt" style={{ marginTop: 22 }}><div className="N" style={{ fontSize: "1.125rem", letterSpacing: ".06em", fontWeight: 700, color: "var(--accent)" }}>{etype ? "Error type" : "Suggested error type"}</div>
      <div className="E" style={{ fontSize: "1.25rem", marginTop: 2 }}>{shown?.label}</div><p className="small" style={{ marginTop: 4 }}>{shown?.note}{!etype && " The type is suggested from your answer and your certainty, by a simple rule. Only you can say which it was."}</p>
      {changing ? <div className="ops" role="group" aria-label="Error type" style={{ marginTop: 10 }}>{ERROR_TYPES.map((e, i) => <button type="button" key={e.id} className="op" aria-pressed={(etype || sug) === e.id} onClick={() => choose(e.id)}><b className="l">{letter(i)}</b><span className="t">{e.label}</span></button>)}</div>
        : <div className="row" style={{ gap: "0 24px" }}>{!etype && <button type="button" className="lk" onClick={() => choose(sug)}>That fits</button>}<button type="button" className="lk" onClick={() => setChanging(true)}>Change error type</button>{etype && <span className="small" role="status">{"✓"} Saved with this answer.</span>}</div>}</div>}</section>
    <section style={{ paddingTop: 8 }}>
      {item.approaches?.length > 1 && <><h2 className="N" style={{ fontSize: "1.625rem", letterSpacing: ".06em", fontWeight: 700 }}>Compare two methods</h2>
        <div className="cmp">{item.approaches.slice(0, 2).map((a, k) => (<div key={k}><div className="N big">{letter(k)}</div><div className="nm"><Md inline>{a.label}</Md></div><div className="small" style={{ marginTop: 4 }}><Md inline>{a.summary}</Md></div>
          {near === null ? <button type="button" className="lk" onClick={() => setNear(k)}>Use {letter(k)}</button> : <p className="small" style={{ marginTop: 6 }}><strong>{near === k ? "You used this. " : ""}{a.correct ? "✓ Correct approach" : "✕ Common wrong approach"}</strong></p>}</div>))}</div></>}
      <div className="field" style={{ marginTop: 30 }}><label className="fd" htmlFor="rf" style={{ fontSize: "1.0625rem" }}>One sentence: what did you assume?</label><input id="rf" className="in" value={why} onChange={e => setWhy(e.target.value)} placeholder="I assumed that…" maxLength={400} /><span className="help">Optional. You may continue without writing it.</span></div>
      <div className="tk-wrap" style={{ marginTop: 30 }}><Ticket busy={busy} onClick={async () => { setBusy(true); await onContinue(why.trim()); setBusy(false); }}>{last ? finishLabel : t("Save and continue")}</Ticket></div>{null}</section></div>);
}
