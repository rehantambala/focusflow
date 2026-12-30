import { useEffect, useMemo, useRef, useState } from "react"; import { io } from "socket.io-client";
import { api, session } from "../lib/api.js"; import { said, t, tn } from "../lib/i18n.js"; import { useAsync, useMainAction, useStepFocus } from "../lib/hooks.js"; import { answered, byTopic, elapsedSince, fmt, judge, kindOf, retryLine, summarise } from "../lib/session.js"; import { CAUSES } from "../lib/notebook.js"; import { refreshBook } from "../lib/book.js";
import { answers, clock, discardDraft, readDraft, resumeLine, writeDraft } from "../lib/testdraft.js"; import { Fail } from "../ui/parts.jsx"; import { AnswerBox, Asked, KIND_WORDS, Sure, rightWords } from "../ui/study.jsx"; import { Load } from "../ui/shellkit.jsx"; import StateCard from "../ui/StateCard.jsx"; import { Box, Chips, Go, Screen } from "../ui/screen.jsx"; import { Rich } from "../ui/ui.jsx"; import { ReportQuestion } from "../ui/Report.jsx"; import { Calibration } from "./Practice.jsx"; import Md from "../ui/Md.jsx"; import Source from "../ui/Source.jsx";

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2));
export const savedTest = () => readDraft(localStorage); export const clearSavedTest = () => discardDraft(localStorage);
const toPractice = () => { location.hash = "#app/practice"; };
export default function Test() {
  const draft = useMemo(savedTest, []), [use, setUse] = useState(draft ? "ask" : "new"), saved = use === "resume" ? draft : null, s = useAsync(() => (use === "new" ? api("/decks") : Promise.resolve(null)), [use]);
  if (use === "ask") return (<Screen title={t("Mock test")}><StateCard where={t("Practice")} icon="resume" title={t("You left a test halfway")} text={resumeLine(draft)} action={<><Go onClick={() => setUse("resume")}>{t("Resume test")}</Go><button type="button" className="lk" onClick={() => { clearSavedTest(); setUse("new"); }}>{t("Discard it and start a new test")}</button></>}>
    <p className="help">{t("Your answers stay on this device until you submit the paper or discard it.")}</p></StateCard></Screen>);
  if (!saved && !s.error && (s.loading || !s.data)) return <Load>{t("Loading questions…")}</Load>;
  if (!saved && s.error) return <Screen title={t("Mock test")}><Fail m={s.error} retry={s.retry} /></Screen>;
  const qs = saved ? saved.qs : s.data.filter(d => d.status === "ready").flatMap(d => (d.mcqs || []).map((m, i) => ({ ...m, deck: d._id, i }))).filter(m => !m.hidden).slice(0, 10);
  if (!qs.length) return (<Screen title={t("No questions yet")} note={t("Add study material first. The questions are written from it.")}><div className="row"><Go href="#app/materials">{t("Add study material")}</Go><a className="lk" href="#app/practice">{t("Back to Practice")}</a></div></Screen>);
  return <Paper init={saved || { attempt: uid(), qs, i: 0, log: [], elapsed: 0 }} resumed={!!saved && (saved.i > 0 || answers(saved).length > 0)} />;
}
// The paper: any question can be opened at any time, and no mark or explanation is shown until it is submitted. The clock shows the time spent; the paper has no limit of its own.
function Paper({ init, resumed }) {
  const { attempt, qs } = init, [i, setI] = useState(init.i), [log, setLog] = useState(init.log), [later, setLater] = useState(init.later || []), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [res, setRes] = useState(null), [err, setErr] = useState(""), [retry, setRetry] = useState(""), [status, setStatus] = useState(resumed ? t("Resumed where you stopped.") : "");
  const began = useRef(Date.now() - (init.elapsed || 0) * 1000), secs = () => elapsedSince(began.current), latest = useRef(), over = useRef(false), [now, setNow] = useState(secs), q = qs[i], mine = log[i], pick = mine?.chosen ?? null, blank = qs.length - log.filter(Boolean).length, rule = session.user()?.scoring;
  const head = useStepFocus(`${i}-${!!res}`); latest.current = { attempt, qs, i, log, later };
  const keep = () => over.current || writeDraft(localStorage, { ...latest.current, elapsed: secs() });
  const opened = useRef(true);
  useEffect(() => { const ok = keep(), first = opened.current; opened.current = false; if (!(first && resumed && ok)) setStatus(ok ? t("Saved on this device just now. Not yet submitted.") : t("Could not save on this device.")); }, [i, log, later]); // each answer is kept as it is given
  useEffect(() => { const id = setInterval(() => { if (over.current) return; setNow(secs()); if (Math.floor(secs()) % 15 === 0) keep(); }, 1000); return () => clearInterval(id); }, []); // the time spent is kept too
  const put = (chosen, level = mine?.level || 0) => { setErr(""); setAsk(false); setLog(l => qs.map((_, k) => (k !== i ? l[k] || null : answered(q, chosen) || kindOf(q) === "nat" && chosen ? { topic: q.topic, level, right: answered(q, chosen) && judge(q, chosen), deck: q.deck, i: q.i, chosen, type: kindOf(q), kind: "mixed" } : null))); };
  const go = k => { setI((k + qs.length) % qs.length); setAsk(false); }, next = () => { setLater(l => l.filter(x => x !== i)); go(i + 1); };
  async function submit() {
    if (busy) return; if (blank && !ask) return setAsk(true); setBusy(true); setErr(""); setRetry("");
    const socket = io(); socket.on("job", e => { if (e.kind === "plan" && e.stage === "retrying") setRetry(retryLine(e)); });
    // A question left blank is sent as one that was not attempted: -1 is no option, and it belongs to no topic total.
    const given = log.filter(x => x && answered({ type: x.type }, x.chosen)), sent = qs.map((x, k) => { const a = log[k]; return a && given.includes(a) ? { ...a, chosen: a.type === "nat" ? Number(a.chosen) : a.chosen } : { topic: x.topic, level: 0, right: false, deck: x.deck, i: x.i, chosen: kindOf(x) === "mcq" ? -1 : null, type: kindOf(x), kind: "mixed" }; });
    try { const out = await api("/test/submit", { method: "POST", json: { attempt, topics: byTopic(given), answers: sent, elapsed: Math.round(secs()) } }); over.current = true; clearSavedTest(); refreshBook(); setRes({ score: out?.score || null, given }); scrollTo({ top: 0, behavior: "instant" }); }
    catch (e) { if (e.status === 409 && e.code !== "full") { over.current = true; clearSavedTest(); location.hash = "#app/plan"; return; } setErr(e.message); } // 409: this same paper is already being saved
    finally { socket.close(); setRetry(""); setBusy(false); }
  }
  if (res) return <Marked {...res} qs={qs} log={log} headRef={head} />;
  const state = k => (log[k] ? t("answered") : later.includes(k) ? t("to return to") : t("not answered"));
  return (<section className="q mk"><div className="q-m"><Asked headRef={head} words={q.q} kicker={`${t("Mock test")}. ${t("Question {v1} of {length}", { v1: i + 1, length: qs.length })}. ${t(KIND_WORDS[kindOf(q)])}`} /><AnswerBox key={i} item={q} pick={pick} onPick={v => put(v)} />
      <div className="row"><Go tone="big" onClick={next}>{t("Save and next")}</Go><button type="button" className="lk" onClick={() => { setLater(l => [...new Set([...l, i])]); go(i + 1); }}>{t("Mark to return to")}</button></div>
      <div className="q-f"><div><button type="button" className="lk" onClick={toPractice}>{t("Save and exit test")}</button><p className="help" role="status">{status}</p></div></div></div>
    <aside className="box"><p className="clock cap" role="timer" aria-label={t("Time spent")}>{clock(now)}</p><p>{t("No marks or explanations are shown until you submit.")}</p>
      <h2 className="ser" id="how-sure">{t("How sure are you?")}</h2><Sure by="how-sure" value={mine?.level || 0} disabled={!mine} onChange={l => put(pick, l)} />
      <ul className="pal">{qs.map((_, k) => <li key={k}><button type="button" data-on={!!log[k] || undefined} aria-current={k === i ? "step" : undefined} aria-label={`${t("Question {n}", { n: k + 1 })}, ${state(k)}`} onClick={() => go(k)}>{k + 1}{later.includes(k) && !log[k] ? "?" : ""}</button></li>)}</ul>
      {rule && <p className="small">{said(rule.line)}</p>}<div className="row"><Go busy={busy} onClick={submit}>{busy ? t("Updating your plan…") : ask ? t("Submit with {n} unanswered", { n: blank }) : t("Submit the paper")}</Go></div><p className="small" role="status">{retry}</p>{err && <Fail m={err} retry={submit} />}</aside></section>);
}
// After the paper: its marks as the server worked them out, then every question with its answer and the reason.
function Marked({ score, given, qs, log, headRef }) {
  const sm = summarise(given), [cause, setCause] = useState({}), [err, setErr] = useState(""); useMainAction({ label: t("Plan"), href: "#app/plan" });
  const name = async (k, id) => { setErr(""); setCause(c => ({ ...c, [k]: id })); try { await api("/mistakes", { method: "POST", json: { questionId: `${qs[k].deck}:${qs[k].i}`, cause: id } }); } catch (e) { setCause(c => ({ ...c, [k]: null })); setErr(e.message); } }, num = v => fmt(Math.round(v * 100) / 100);
  return (<Screen headRef={headRef} title={score ? t("{n} of {total}", { n: num(score.net), total: fmt(score.maxMarks) }) : t("{right} of {total} right", { right: sm.right, total: qs.length })} note={t("This is practice, not a prediction. Your plan has been made again from your results.")}>
    {score && <ul className="cards">{[["a", score.marks, t("Earned"), tn(score.correct, "{n} question right.", "{n} questions right.")], ["b", score.penalty, t("Deducted"), tn(score.wrong, "{n} question wrong.", "{n} questions wrong.")], ["c", score.unattempted, t("Not attempted"), t("A blank answer costs nothing.")]].map(([k, n, head, text]) => <li key={k} className="card"><b className="card-n cap">{num(n)}</b><h3 className="ser">{head}</h3><p>{text}</p></li>)}</ul>}
    <div className="row"><Go tone="big" href="#app/plan">{t("Open my plan")}</Go><a className="lk" href="#app/notebook">{t("Open the mistake book")}</a></div>
    <Box title={t("When you said you were sure, were you right?")}><Calibration by={sm.by} />{sm.confidentWrong > 0 && <p>{tn(sm.confidentWrong, "{n} answer you were sure about was incorrect.", "{n} answers you were sure about were incorrect.")} {t("These are the answers worth studying first, and they return in your plan.")}</p>}</Box>
    <section><h2 className="ser">{t("Every question, with its answer")}</h2>{err && <Fail m={err} />}{qs.map((q, k) => { const a = log[k], right = a && judge(q, a.chosen); return (<details key={k} className="rv"><summary><b>{k + 1}</b><span><Md inline>{q.q}</Md></span><b>{!a ? t("Not attempted") : right ? t("Correct") : t("Wrong")}</b></summary>
      <AnswerBox item={q} pick={a?.chosen ?? null} done level={a?.level} onPick={() => {}} />{(!a || !right) && <p><b><Rich text={t("The answer is {answer}.")} parts={{ answer: rightWords(q) }} /></b></p>}<Md>{q.explanation}</Md><Source src={q.src} />
      {q.approaches?.length > 1 && <><h3>{t("Compare two methods")}</h3><ul>{q.approaches.slice(0, 2).map((x, n) => <li key={n}><b><Md inline>{x.label}</Md></b> ({x.correct ? t("Correct approach") : t("Common wrong approach")}). <Md inline>{x.summary}</Md></li>)}</ul></>}
      {a && !right && <><h3>{t("What went wrong?")}</h3><Chips label={t("What went wrong?")} value={cause[k]} onChange={id => name(k, id)} options={CAUSES.map(c => [c.id, t(c.label)])} /></>}{q.deck && <ReportQuestion item={q} />}</details>); })}</section></Screen>);
}
