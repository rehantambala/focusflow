import { useEffect, useRef, useState } from "react"; import { api } from "../lib/api.js"; import { useAsync } from "../lib/hooks.js"; import { isStill } from "../lib/nav.js";
import { t, tn, said } from "../lib/i18n.js"; import { Answer, Fail, Strip } from "../ui/parts.jsx"; import { ReportQuestion } from "../ui/Feedback.jsx"; import { Rich } from "../ui/ui.jsx"; import { Box, Chip, Chips, Go, Screen } from "../ui/screen.jsx";
import { answered, answerText, breakEven, certainCost, fmt, judge, kindOf, letter, mark, mostMarks, signed, summarise, CERTAINTY } from "../lib/session.js"; import { CAUSES, returnLine } from "../lib/notebook.js"; import { daysBetween, todayStr } from "../lib/dates.js";
import Md from "../ui/Md.jsx"; import Source from "../ui/Source.jsx";

const NOTE = 200, SAID = ["", "You were guessing.", "You were fairly sure.", "You were certain."];
const typing = e => e.target.matches?.("input:not([type=checkbox]),textarea,select") || e.target.isContentEditable || e.target.closest?.("dialog");
// The four answers as lettered circles. After the marking the right one and the learner's own are named in words as well as in colour.
function Circles({ item, pick, done, onPick }) {
  return (<div className="qo" role="group" aria-label={t("Options")}>{item.options.map((o, n) => { const tag = done && (n === item.answer ? "right" : n === pick ? "wrong" : "");
    return (<button type="button" key={n} className={"op " + (tag || "")} aria-pressed={pick === n} aria-disabled={done || undefined} onClick={() => !done && onPick(n)}><b className="l">{letter(n)}</b><span className="t"><Md inline>{o}</Md>{tag && <strong className="qo-tag">{tag === "right" ? t("Correct answer") : t("Your answer")}</strong>}</span></button>); })}</div>);
}
// A question on one page: the answer, then how sure, which marks it. The verdict and the reason follow below. A to D choose, 1 to 3 say how sure, Enter goes on.
// book: what the notebook holds of this answer: { ok, retryAt }, { cleared }, { streak, retryAt } or { failed }.
export function Question({ item, pick, level, n, total, left, last, headRef, exit, book, cause, onPick, onLevel, onCause, onNote, onNext }) {
  const has = answered(item, pick), done = level > 0, right = done && judge(item, pick), mcq = kindOf(item) === "mcq", panel = useRef(), act = useRef(), [note, setNote] = useState(""), [kept, setKept] = useState("");
  act.current = e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing || typing(e)) return;
    const k = e.key.toLowerCase(), at = "abcdefghij".indexOf(k);
    if (k === "enter") { if (done && !e.target.closest?.(".vq button,.vq a,.qt button,.qt a,header,nav")) { e.preventDefault(); onNext(); } return; }
    if (done) return;
    if (k.length === 1 && at >= 0 && at < (item.options?.length || 0)) { if (mcq) onPick(at); else { const c = Array.isArray(pick) ? pick : []; onPick(c.includes(at) ? c.filter(x => x !== at) : [...c, at].sort()); } }
    else if (["1", "2", "3"].includes(k) && has) onLevel(+k);
  };
  useEffect(() => { const k = e => act.current(e); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  useEffect(() => { if (done) panel.current?.scrollIntoView({ block: "start", behavior: isStill() ? "instant" : "smooth" }); }, [done]);
  const saveNote = () => { const v = note.replace(/\s+/g, " ").trim(); if (v && v !== kept) { setKept(v); onNote(v); } };
  return (<Screen ground="soft" size="small" title={t("Answer")} method="question" chips={<><Chip>{t("Question {v1} of {length}", { v1: n + 1, length: total })}</Chip><Chip tone="amber">{t("{n} min left", { n: left })}</Chip></>}>
    <div className="qz"><Strip n={done ? n + 1 : n} total={total} label={t("Question {v1} of {length}", { v1: n + 1, length: total })} /><p className="lab acc">{item.topic}</p><h2 ref={headRef} tabIndex={-1} className="qz-q"><Md inline>{item.q}</Md></h2>
      {mcq ? <Circles item={item} pick={pick} done={done} onPick={onPick} /> : <fieldset className="qz-f" disabled={done}><Answer q={item} pick={pick} onPick={onPick} /></fieldset>}
      <h3 className="lab" id="how-sure">{t("How sure are you?")}</h3><p className="small" id="sure-help">{has ? t("Your choice marks the answer.") : t("Choose an answer first.")}</p>
      <div className="qs" role="group" aria-labelledby="how-sure" aria-describedby="sure-help">{CERTAINTY.map(c => <button type="button" key={c.level} className="op" disabled={!has} aria-pressed={level === c.level} aria-disabled={done || undefined} onClick={() => !done && onLevel(c.level)}>
        <b className="l">{c.level}</b><span className="t">{t(c.label)} <span className="small">{t("Right {right}, wrong {wrong}", { right: signed(mark(c.level, true)), wrong: signed(mark(c.level, false)) })}</span></span></button>)}</div>
      <div className="qt">{exit}{done && item.deck && <ReportQuestion item={item} />}<p className="kb"><Rich text={t("{a} to {d} choose, {k} how sure, {enter} next")} parts={{ a: <kbd>A</kbd>, d: <kbd>D</kbd>, k: <><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></>, enter: <kbd>{t("Enter")}</kbd> }} /></p></div></div>
    <section ref={panel} className={"vq" + (done ? right ? " ok" : " no" : "")} aria-label={t("Result of this answer")}>
      <div aria-live="polite">{done && <><p className="lab">{t(SAID[level])} {!right && t("The answer is {answer}.", { answer: answerText(item) })}</p><p className="vq-b">{right ? t("Correct.") : t("Not quite.")}</p><p className="vq-m num">{signed(mark(level, right))} {t("marks")}</p><div className="vq-w"><Md>{item.explanation}</Md></div></>}</div>
      {done && <><Source src={item.src} />{!right && <div className="vq-y"><h3 className="lab">{t("What went wrong?")}</h3><Chips label={t("What went wrong?")} value={cause} onChange={onCause} options={CAUSES.map(c => [c.id, t(c.label)])} />
        <label className="lab" htmlFor="why-one">{t("In one line, why was it wrong? (optional)")}</label><input id="why-one" className="in" value={note} maxLength={NOTE} autoComplete="off" placeholder={t("For example: I confused speed with acceleration")} onChange={e => setNote(e.target.value)} onBlur={saveNote} onKeyDown={e => { if (e.key === "Enter") saveNote(); }} /></div>}
        <p className="vq-s" role="status">{!book ? "" : book.why ? book.why : book.failed ? t("This answer is not in your mistake notebook yet. It is sent again when the session ends.") : book.cleared ? t("Right twice in a row. It is cleared from your mistake notebook.") : book.streak ? `${t("Right once.")} ${returnLine(book.retryAt)}` : book.retryAt ? `${t("Saved to your mistake notebook.")} ${returnLine(book.retryAt)}${kept ? ` ${t("Your note is kept with it.")}` : ""}` : ""}</p>
        <Go tone="amber" onClick={onNext}>{last ? t("Finish session") : t("Next question")}</Go></>}</section>
  </Screen>);
}

const Ring = ({ right, total }) => { const c = 2 * Math.PI * 50; return (<div className="rg"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" /><circle cx="60" cy="60" r="50" className="on" strokeDasharray={`${c * right / total} ${c}`} /></svg><p>{right}<small>{t("right of {n}", { n: total })}</small></p></div>); };
const tile = x => { const m = mark(x.level, x.right), sure = t(CERTAINTY[x.level - 1]?.label || "No certainty stated"); return { m, tone: m > 0 ? "p" : m < 0 ? "n" : undefined, words: x.right ? t("{certainty}, right", { certainty: sure }) : m < 0 ? t("{certainty}, wrong", { certainty: sure }) : t("{certainty}, wrong, no cost", { certainty: sure }) }; };
function Calibration({ by }) {
  return (<div className="cb">{[...by].reverse().map(b => { const p = b.n ? b.right / b.n : 0, at = breakEven(b.level), pc = x => Math.round(x * 100);
    return (<div key={b.level}><h3>{t(b.label)}</h3><div className="cb-b" aria-hidden="true"><i data-low={(b.n > 0 && at !== null && p < at) || undefined} style={{ width: `${p * 100}%` }} />{at !== null && <u style={{ left: `${at * 100}%` }} />}</div>
      <p className="small">{b.n ? t("Right {right} of {n} ({p}%).", { right: b.right, n: b.n, p: pc(p) }) : t("No answers at this level.")} {at !== null ? `${t("It pays only if you are right more than {p}% of the time.", { p: pc(at) })}${b.n && p < at ? ` ${t("You were below that.")}` : ""}` : mark(b.level, false) === 0 ? t("A wrong answer at this level costs nothing.") : ""}</p></div>); })}</div>);
}
// The next steps come from the plan as it stands: the topics the last mock test showed to be weak or, when there are none, the next planned day.
function NextSteps() {
  const p = useAsync(() => api("/plan"), []).data, weak = (p?.weakTopics || []).slice(0, 3), today = todayStr(), day = (p?.days || []).find(d => d.date > today && !d.rest && d.tasks?.length); if (!weak.length && !day) return null;
  return (<section className="box nx"><h2 className="lab acc">{t("What to do next")}</h2>{weak.length > 0 ? <ol>{weak.map(w => <li key={w.topic}><b>{w.topic}.</b> {t("{v1}% right so far.", { v1: Math.round(w.accuracy * 100) })}</li>)}</ol>
    : <><p>{daysBetween(today, day.date) === 1 ? t("Planned for tomorrow:") : t("Planned for the next study day:")}</p><ul>{day.tasks.map((x, i) => <li key={i}><b>{said(x.topic)}</b> {t("{n} min", { n: x.minutes })}</li>)}</ul></>}<div className="row"><Go tone="amber" href="#app/plan">{t("Open the plan")}</Go></div></section>);
}
// The end of a session. cards: the log of recall cards; log: the log of questions. kept: whether the answers are stored, so what is said of the notebook is true.
export function Result({ log, cards, headRef, stored, onRetry, children }) {
  const sm = summarise(log), most = mostMarks(log.length), cost = certainCost(log), wrong = new Set(log.filter(x => !x.right).map(x => `${x.deck}:${x.i}`)).size, remembered = cards.filter(x => x.right).length, sureCards = cards.filter(x => !x.right && x.level >= 2).length;
  return (<Screen ground="crimson" size="small" headRef={headRef} title={t("Result")} method={log.length ? "result" : undefined} chips={<>{log.length > 0 && <Chip tone="cream">{t("{right} of {total} right", { right: sm.right, total: sm.total })}</Chip>}{cards.length > 0 && <Chip tone="amber">{t("{right} of {total} remembered", { right: remembered, total: cards.length })}</Chip>}</>}>
    {stored === "failed" && <Fail m={t("Your results could not be saved, so they will not shape your plan.")} retry={onRetry} />}
    {log.length > 0 && <><div className="sc"><div><h2 className="lab acc">{t("Your marks")}</h2><p className="sc-n"><small><Rich text={t("{marks} of {most}")} parts={{ marks: <b>{fmt(sm.score)}</b>, most }} /></small></p>
      {cost && <p className="sc-i">{cost.n === 1 ? t("One answer you were certain about was wrong. It cost {cost} marks. Without it you would have {without}.", { cost: cost.cost, without: fmt(cost.without) }) : t("{n} answers you were certain about were wrong. They cost {cost} marks.", { n: cost.n, cost: cost.cost })}</p>}</div><Ring right={sm.right} total={sm.total} /></div>
      <Box title={tn(log.length, "Your answer, with its marks", "Your {n} answers, with their marks")}><ol className="lg">{log.map((x, i) => { const k = tile(x); return <li key={i} data-tone={k.tone}><span className="lab">{t("Q{n}", { n: i + 1 })}</span><b>{signed(k.m)}</b><span>{k.words}</span></li>; })}</ol></Box>
      <Box title={t("When you said you were sure, were you right?")}><Calibration by={sm.by} /><p className="small">{t("The amber mark is the break-even point worked out from the marks.")}</p></Box></>}
    {sureCards > 0 && <Box title={t("Cards you were sure about")}><p>{tn(sureCards, "{n} card you were sure about was not remembered.", "{n} cards you were sure about were not remembered.")} {t("Cards return tomorrow and in a week.")}</p></Box>}
    {wrong > 0 && stored === "ok" && <section className="box nl"><p className="sc-n">{wrong}</p><div><p>{tn(wrong, "{n} wrong answer is now in your mistake notebook.", "{n} wrong answers are now in your mistake notebook.")}</p><a className="lk" href="#app/notebook">{t("Open the notebook")}</a></div></section>}
    <NextSteps />{children}</Screen>);
}
