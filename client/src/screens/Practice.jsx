import { useEffect, useRef, useState } from "react"; import { api } from "../lib/api.js"; import { useAsync } from "../lib/hooks.js"; import { isStill } from "../lib/nav.js";
import { t, tn, said } from "../lib/i18n.js"; import { Fail } from "../ui/parts.jsx"; import { ReportQuestion } from "../ui/Report.jsx"; import { AnswerBox, Asked, KIND_WORDS, Sure, THICK, px, rightWords } from "../ui/study.jsx"; import { Rich } from "../ui/ui.jsx"; import { Box, Chips, Go, Screen } from "../ui/screen.jsx";
import { answered, breakEven, certainCost, fmt, judge, kindOf, mark, mostMarks, signed, summarise, CERTAINTY } from "../lib/session.js"; import { CAUSES, returnLine } from "../lib/notebook.js"; import { daysBetween, todayStr } from "../lib/dates.js";
import Md from "../ui/Md.jsx"; import Source from "../ui/Source.jsx";

const NOTE = 200, SAID = ["", "You were guessing.", "You were fairly sure.", "You were certain."];
const typing = e => e.target.matches?.("input:not([type=checkbox]),textarea,select") || e.target.isContentEditable || e.target.closest?.("dialog");
export const verdict = (level, right) => { const n = Math.abs(mark(level, right)); return right ? (n === 1 ? t("Correct. {n} mark.", { n }) : t("Correct. {n} marks.", { n })) : n ? t("Not this one. {n} marks lost.", { n }) : t("Not this one. Nothing lost."); };
// A question on one page: the answer, then how sure, which marks it. The verdict takes the place of the choice of certainty. A to D choose, 1 to 3 say how sure, Enter goes on.
// book: what the mistake book holds of this answer: { ok, retryAt }, { cleared }, { streak, retryAt } or { failed }.
export function Question({ item, pick, level, n, total, left, last, headRef, exit, book, cause, problem, onPick, onLevel, onCause, onNote, onNext }) {
  const has = answered(item, pick), done = level > 0, right = done && judge(item, pick), mcq = kindOf(item) === "mcq", panel = useRef(), told = useRef(), act = useRef(), [note, setNote] = useState(""), [kept, setKept] = useState("");
  act.current = e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing || typing(e)) return;
    const k = e.key.toLowerCase(), at = "abcdefghij".indexOf(k);
    if (k === "enter") { if (done && !e.target.closest?.(".sd button,.sd a,.q-f button,.q-f a,header,nav")) { e.preventDefault(); onNext(); } return; }
    if (done) return;
    if (k.length === 1 && at >= 0 && at < (item.options?.length || 0)) { if (mcq) onPick(at); else { const c = Array.isArray(pick) ? pick : []; onPick(c.includes(at) ? c.filter(x => x !== at) : [...c, at].sort()); } }
    else if (["1", "2", "3"].includes(k) && has) onLevel(+k);
  };
  useEffect(() => { const k = e => act.current(e); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  // The buttons that said how sure are gone once the answer is marked, so the focus goes to the verdict.
  useEffect(() => { if (!done) return; told.current?.focus({ preventScroll: true }); const r = panel.current?.getBoundingClientRect(); if (r && (r.top > innerHeight * .7 || r.top < 0)) panel.current.scrollIntoView({ block: "start", behavior: isStill() ? "instant" : "smooth" }); }, [done]);
  const saveNote = () => { const v = note.replace(/\s+/g, " ").trim(); if (v && v !== kept) { setKept(v); onNote(v); } };
  return (<section className="q"><div className="q-m"><Asked headRef={headRef} words={item.q} kicker={`${item.topic}. ${t("Question {v1} of {length}", { v1: n + 1, length: total })}. ${t(KIND_WORDS[kindOf(item)])}`} />
      <AnswerBox item={item} pick={pick} onPick={onPick} done={done} level={level} />
      <div className="q-f">{exit}{done && item.deck && <ReportQuestion item={item} />}<p className="small">{t("{n} min left", { n: left })}</p><p className="kb"><Rich text={t("{a} to {d} choose, {k} how sure, {enter} next")} parts={{ a: <kbd>A</kbd>, d: <kbd>D</kbd>, k: <><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></>, enter: <kbd>{t("Enter")}</kbd> }} /></p></div></div>
    <aside className="sd" ref={panel} aria-label={done ? t("Result of this answer") : t("How sure are you?")}>
      {!done && <><h2 className="ser" id="how-sure">{t("How sure are you?")}</h2><p id="sure-help">{has ? t("The surer you are, the thicker the mark. Your choice marks the answer.") : t("Choose an answer first.")}</p><Sure by="how-sure" describedBy="sure-help" scored disabled={!has} onChange={onLevel} /></>}
      <div aria-live="polite">{done && <><h2 className="ser" ref={told} tabIndex={-1}>{verdict(level, right)}</h2><p><b>{t(SAID[level])} {!right && <Rich text={t("The answer is {answer}.")} parts={{ answer: rightWords(item) }} />}</b></p><div className="sd-w"><Md>{item.explanation}</Md></div></>}</div>
      {done && <><Source src={item.src} />{!right && <div className="sd-y"><h3>{t("What went wrong?")}</h3><Chips label={t("What went wrong?")} value={cause} onChange={onCause} options={CAUSES.map(c => [c.id, t(c.label)])} />
        <label className="fd" htmlFor="why-one">{t("In one line, why was it wrong? (optional)")}</label><input id="why-one" className="in" value={note} maxLength={NOTE} autoComplete="off" placeholder={t("For example: I confused speed with acceleration")} onChange={e => setNote(e.target.value)} onBlur={saveNote} onKeyDown={e => { if (e.key === "Enter") saveNote(); }} /></div>}
        <p className="sd-s" role="status">{!book ? "" : book.why ? book.why : book.failed ? t("This answer is not in your mistake book yet. It is sent again when the session ends.") : book.cleared ? t("Right twice in a row. It is cleared from your mistake book.") : book.streak ? `${t("Right once.")} ${returnLine(book.retryAt)}` : book.retryAt ? `${t("Saved to your mistake book.")} ${returnLine(book.retryAt)}${kept ? ` ${t("Your note is kept with it.")}` : ""}` : ""}</p>{problem}
        <div className="row"><Go onClick={onNext}>{last ? t("Finish session") : t("Next question")}</Go></div></>}</aside></section>);
}

const tile = x => { const m = mark(x.level, x.right), sure = t(CERTAINTY[x.level - 1]?.label || "No certainty stated"); return { m, tone: m > 0 ? "p" : m < 0 ? "n" : undefined, words: x.right ? t("{certainty}, right", { certainty: sure }) : m < 0 ? t("{certainty}, wrong", { certainty: sure }) : t("{certainty}, wrong, no cost", { certainty: sure }) }; };
export function Calibration({ by }) {
  return (<div className="cb">{[...by].reverse().map(b => { const p = b.n ? b.right / b.n : 0, at = breakEven(b.level), pc = x => Math.round(x * 100);
    return (<div key={b.level}><h3>{t(b.label)}</h3><div className="cb-b" aria-hidden="true"><i data-low={(b.n > 0 && at !== null && p < at) || undefined} style={{ width: `${p * 100}%` }} />{at !== null && <u style={{ left: `${at * 100}%` }} />}</div>
      <p className="small">{b.n ? t("Right {right} of {n} ({p}%).", { right: b.right, n: b.n, p: pc(p) }) : t("No answers at this level.")} {at !== null ? `${t("It pays only if you are right more than {p}% of the time.", { p: pc(at) })}${b.n && p < at ? ` ${t("You were below that.")}` : ""}` : mark(b.level, false) === 0 ? t("A wrong answer at this level costs nothing.") : ""}</p></div>); })}</div>);
}
// The next steps come from the plan as it stands: the topics the last mock test showed to be weak or, when there are none, the next planned day.
function NextSteps() {
  const p = useAsync(() => api("/plan"), []).data, weak = (p?.weakTopics || []).slice(0, 3), today = todayStr(), day = (p?.days || []).find(d => d.date > today && !d.rest && d.tasks?.length); if (!weak.length && !day) return null;
  return (<section className="box nx"><h2 className="lab acc">{t("What to do next")}</h2>{weak.length > 0 ? <ol>{weak.map(w => <li key={w.topic}><b>{w.topic}.</b> {t("{v1}% right so far.", { v1: Math.round(w.accuracy * 100) })}</li>)}</ol>
    : <><p>{daysBetween(today, day.date) === 1 ? t("Planned for tomorrow:") : t("Planned for the next study day:")}</p><ul>{day.tasks.map((x, i) => <li key={i}><b>{said(x.topic)}</b> {t("{n} min", { n: x.minutes })}</li>)}</ul></>}<div className="row"><Go href="#app/plan">{t("Open the plan")}</Go></div></section>);
}
// The end of a session. cards: the log of recall cards; log: the log of questions. kept: whether the answers are stored, so what is said of the notebook is true.
export function Result({ log, cards, headRef, stored, onRetry, back, children }) {
  const sm = summarise(log), most = mostMarks(log.length), cost = certainCost(log), wrong = new Set(log.filter(x => !x.right).map(x => `${x.deck}:${x.i}`)).size, remembered = cards.filter(x => x.right).length, sureCards = cards.filter(x => !x.right && x.level >= 2).length;
  const marks = log.length > 0 && t("{marks} of {most} marks.", { marks: fmt(sm.score), most });
  return (<Screen headRef={headRef} title={log.length ? t("{right} of {total} right", { right: sm.right, total: sm.total }) : t("{right} of {total} remembered", { right: remembered, total: cards.length })} method={log.length ? "result" : undefined}
    note={[marks, log.length > 0 && cards.length > 0 && t("{right} of {total} cards remembered.", { right: remembered, total: cards.length })].filter(Boolean).join(" ") || t("Each card returns on its own date.")}>
    {stored === "failed" && <Fail m={t("Your results could not be saved, so they will not shape your plan.")} retry={onRetry} />}
    <div className="two"><section className="box nl"><h2 className="lab acc">{t("What changes next")}</h2><p>{wrong > 0 && stored === "ok" ? tn(wrong, "{n} wrong answer is now in your mistake book.", "{n} wrong answers are now in your mistake book.") : !wrong ? t("Nothing went into your mistake book.") : ""}</p>
        {cost && <p className="sc-i">{cost.n === 1 ? t("One answer you were certain about was wrong. It cost {cost} marks. Without it you would have {without}.", { cost: cost.cost, without: fmt(cost.without) }) : t("{n} answers you were certain about were wrong. They cost {cost} marks.", { n: cost.n, cost: cost.cost })}</p>}
        <div className="row">{back}{wrong > 0 && stored === "ok" && <a className="lk" href="#app/notebook">{t("Open the mistake book")}</a>}</div></section>{children}</div>
    {log.length > 0 && <><Box title={tn(log.length, "Your answer, with its marks", "Your {n} answers, with their marks")}><ol className="lg">{log.map((x, i) => { const k = tile(x); return <li key={i} data-tone={k.tone} style={px(THICK[x.level])}><span>{t("Q{n}", { n: i + 1 })}</span><b>{signed(k.m)}</b><span>{k.words}</span></li>; })}</ol></Box>
      <Box title={t("When you said you were sure, were you right?")}><Calibration by={sm.by} /><p className="small">{t("The upright mark is the break-even point worked out from the marks.")}</p></Box></>}
    {sureCards > 0 && <Box title={t("Cards you were sure about")}><p>{tn(sureCards, "{n} card you were sure about was not remembered.", "{n} cards you were sure about were not remembered.")} {t("Cards return tomorrow and in a week.")}</p></Box>}
    <NextSteps /></Screen>);
}
