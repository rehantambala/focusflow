import StateCard from "../ui/StateCard.jsx"; import { Go, Screen } from "../ui/screen.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { api, session } from "../lib/api.js"; import { said, t, tn } from "../lib/i18n.js"; import { useAsync, useGround, useStepFocus } from "../lib/hooks.js";
import { Answer, Certainty, Fail, Strip } from "../ui/parts.jsx"; import { Count, Flag, Ticket, sz } from "../ui/ui.jsx"; import Feedback from "../ui/Feedback.jsx";
import { answered, judge, kindOf, byTopic, elapsedSince, fmt, retryLine, summarise } from "../lib/session.js";

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2));
import { answerPending, discardDraft, readDraft, resumeLine, writeDraft } from "../lib/testdraft.js";
import Md from "../ui/Md.jsx";
export const savedTest = () => readDraft(localStorage); export const clearSavedTest = () => discardDraft(localStorage);
const toPractice = () => { location.hash = "#app/practice"; };

export default function Test() {
  const draft = useMemo(savedTest, []), [use, setUse] = useState(draft ? "ask" : "new"), saved = use === "resume" ? draft : null, s = useAsync(() => (use === "new" ? api("/decks") : Promise.resolve(null)), [use]);
  if (use === "ask") return (<Screen ground="crimson" title={t("Mock test")}><StateCard where={t("Practice")} icon="resume" title={t("You left a test halfway")} text={resumeLine(draft)} action={<><Go tone="amber" onClick={() => setUse("resume")}>{t("Resume test")}</Go><button type="button" className="lk" onClick={() => { clearSavedTest(); setUse("new"); }}>{t("Discard it and start a new test")}</button></>}>
    <p className="help">{t("Your answers stay on this device until you submit the paper or discard it.")}</p></StateCard></Screen>);
  if (!saved && !s.error && (s.loading || !s.data)) return <p role="status" className="sub">{t("Loading questions…")}</p>;
  if (!saved && s.error) return <Fail m={s.error} retry={s.retry} />;
  const qs = saved ? saved.qs : s.data.filter(d => d.status === "ready").flatMap(d => (d.mcqs || []).map((m, i) => ({ ...m, deck: d._id, i }))).filter(m => !m.hidden).slice(0, 10);
  if (!qs.length) return (<div className="stack" style={{ maxWidth: 560 }}><h1 className="H h1" style={sz(40, 72)}>{t("No questions yet")}</h1><p className="sub">{t("Add study material first. The questions are written from it.")}</p>
    <div className="row"><div className="tk-wrap" style={{ flex: "1 1 260px" }}><Ticket href="#app/materials">{t("Add study material")}</Ticket></div><a className="lk" href="#app/practice">{t("Back to Practice")}</a></div></div>);
  return <Paper init={saved || { attempt: uid(), qs, i: 0, log: [], elapsed: 0 }} resumed={!!saved && (saved.i > 0 || saved.log.length > 0)} />;
}

function Paper({ init, resumed }) {
  const { attempt, qs } = init;
  const pending = answerPending(init) ? init.log[init.i] : null; // an answer was given and its explanation was on screen when the page closed
  const [i, setI] = useState(init.i), [log, setLog] = useState(init.log), [step, setStep] = useState(pending ? "review" : "choose"), [pick, setPick] = useState(pending ? pending.chosen : null), [level, setLevel] = useState(pending ? pending.level : 0), [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false), [score, setScore] = useState(null), [err, setErr] = useState(""), [retry, setRetry] = useState(""), [status, setStatus] = useState(resumed ? t("Resumed where you stopped.") : ""), certRef = useRef(), began = useRef(Date.now() - (init.elapsed || 0) * 1000), secs = () => elapsedSince(began.current), latest = useRef();
  const done = i >= qs.length, q = qs[i];
  useGround(done ? "crimson" : null);
  const head = useStepFocus(`${i}-${step}-${done}`);
  latest.current = { attempt, qs, i, log };
  const keep = () => writeDraft(localStorage, { ...latest.current, elapsed: secs() });
  const opened = useRef(true);
  useEffect(() => { const ok = keep(); if (opened.current && resumed) { opened.current = false; if (ok) return; } opened.current = false; setStatus(ok ? t("Saved on this device just now. Not yet submitted.") : t("Could not save on this device.")); }, [i, log]); // each answer is kept as it is given
  useEffect(() => { const id = setInterval(keep, 15000); return () => clearInterval(id); }, []); // the time spent is kept too
  useEffect(() => { if (pick !== null && step === "choose" && kindOf(q) === "mcq") certRef.current?.focus(); }, [pick === null]);
  const next = () => { setI(i + 1); setStep("choose"); setPick(null); setLevel(0); setWhy(""); setErr(""); };
  // Tapping a level locks the answer in. The explanation shows at once, as in practice.
  function lock(l) { if (!answered(q, pick)) return; setLevel(l); setErr(""); setLog([...log, { topic: q.topic, level: l, right: judge(q, pick), deck: q.deck, i: q.i, chosen: pick, type: kindOf(q), kind: "mixed" }]); setStep("review"); }
  const chooseType = id => setLog(l => l.map((x, k) => (k === l.length - 1 ? { ...x, errorType: id } : x)));
  async function cont(note) { if (note) { try { await api("/reflections", { method: "POST", json: { text: note } }); } catch { /* the answer is already kept on this device */ } } next(); }
  async function update() {
    setBusy(true); setErr(""); setRetry("");
    const socket = io(); socket.on("job", e => { if (e.kind === "plan" && e.stage === "retrying") setRetry(retryLine(e)); });
    try { const res = await api("/test/submit", { method: "POST", json: { attempt, topics: byTopic(log), answers: log, elapsed: Math.round(secs()) } }); clearSavedTest();
      if (res?.score && res.score.rule !== "generic") { setScore(res.score); setBusy(false); } else location.hash = "#app/plan"; } // an exam rule has its own marks: show them before leaving
    catch (e) { if (e.status === 409 && e.code !== "full") { clearSavedTest(); location.hash = "#app/plan"; return; } setErr(e.message); setBusy(false); } // 409: this same paper is already being saved
    finally { socket.close(); setRetry(""); }
  }
  const exit = <div style={{ marginTop: 20 }}><button type="button" className="lk" onClick={toPractice}>{t("Save and exit test")}</button><p className="help" role="status" style={{ marginTop: 2 }}>{status}</p></div>;

  if (done) { const sm = summarise(log), rule = session.user()?.scoring;
    return (<div className="cols" style={{ "--a": "6fr", "--b": "5fr", "--gap": "72px" }}><section><Flag tone="amber">{t("Paper complete")}</Flag>
      <h1 ref={head} tabIndex={-1} className="H h1" style={{ ...sz(40, 96), marginTop: 14 }}>{t("{right} of {total} right", { right: sm.right, total: sm.total })}</h1>
      {!rule || rule.id === "generic" ? <div className="N" style={{ fontSize: "2.75rem", marginTop: 6 }}><Count n={sm.score} format={v => fmt(Math.round(v))} /> {t("marks")}</div>
        : score ? <><div className="N" style={{ fontSize: "2.75rem", marginTop: 6 }}><Count n={score.net} format={v => fmt(Math.round(v * 100) / 100)} /> {t("of {max} marks", { max: fmt(score.maxMarks) })}</div><p className="small" style={{ marginTop: 6 }}>{t("{v1} earned, {v2} deducted, {v3} not attempted.", { v1: fmt(score.marks), v2: fmt(score.penalty), v3: tn(score.unattempted, "{n} question", "{n} questions") })}</p></>
        : <p className="small" style={{ marginTop: 10 }}>{t("Marks under this rule are calculated when you submit.")}</p>}
      {rule && <p className="small" style={{ marginTop: 6, maxWidth: 520 }}>{said(rule.line)}</p>}
      <p className="sub" style={{ marginTop: 14, maxWidth: 520 }}>{t("Your plan is rebuilt from your results across all papers. This can take a minute. Submitting again does not count this paper twice.")}</p>
      <p className="small" role="status" style={{ marginTop: 8 }}>{retry}</p>
      {err && <div style={{ marginTop: 14 }}><Fail m={err} retry={update} /></div>}
      <div className="tk-wrap" style={{ marginTop: 22 }}>{score ? <Ticket href="#app/plan">{t("Open my plan")}</Ticket> : <Ticket busy={busy} onClick={update}>{busy ? t("Updating your plan…") : t("Update my plan")}</Ticket>}</div>
      <p style={{ marginTop: 16 }}><button type="button" className="lk" onClick={toPractice}>{t("Back to Practice without updating")}</button></p></section>
      <section style={{ paddingTop: 34 }}><h2 className="lab acc">{t("Certainty and accuracy")}</h2><div className="cal">{sm.by.map(b => <div key={b.level}><div className="N">{b.n ? t("{right} of {n}", { right: b.right, n: b.n }) : "–"}</div><div className="small">{t(b.label)}</div></div>)}</div><p className="small" style={{ marginTop: 8 }}>{t("Answers that were right, at each level of certainty.")}</p>
        {sm.confidentWrong > 0 && <div className="rule acc" style={{ marginTop: 14, paddingTop: 8, borderTopColor: "#FEB914" }}><h2 className="lab acc" style={{ fontSize: "1.25rem" }}>{t("Confident errors")}</h2>
          <p style={{ fontSize: "1.0625rem" }}>{tn(sm.confidentWrong, "{n} answer you were sure about was incorrect.", "{n} answers you were sure about were incorrect.")} {t("These are the answers worth studying first, and they return in your plan.")}</p></div>}</section></div>); }

  const head1 = <div className="pcount"><div className="N" aria-hidden="true">{i + 1} / {qs.length}</div><span className="E"><span className="hl" style={{ padding: "4px 8px", margin: 0 }}>{t("Mock test")}</span></span></div>;
  const strip = <Strip n={i} total={qs.length} label={t("Question {v1} of {length}", { v1: i + 1, length: qs.length })} />;
  if (step === "review") return (<><Feedback item={q} pick={pick} level={level} n={i} total={qs.length} last={i + 1 === qs.length} headRef={head} onType={chooseType} onContinue={cont} finishLabel={t("See my result")} /><p className="help" role="status" style={{ marginTop: 14 }}>{status}</p></>);
  return (<div className="cols" style={{ "--a": "7fr", "--b": "4fr", "--gap": "72px" }}><section>{head1}{strip}
    <div className="qtopic">{q.topic}</div><h1 ref={head} tabIndex={-1} className="qtext"><Md inline>{q.q}</Md></h1>
    <div style={{ marginTop: 26, maxWidth: 760 }}><Answer q={q} pick={pick} onPick={v => { setPick(v); setErr(""); }} /></div>
    <div className="field" style={{ marginTop: 24, maxWidth: 760 }}><label className="fd" htmlFor="why">{t("Say why in one line, aloud or typed")}</label><input id="why" className="in" value={why} onChange={e => setWhy(e.target.value)} /><span className="help">{t("For you only. It is not stored.")}</span></div></section>
    <aside style={{ paddingTop: 88 }}>{!answered(q, pick) ? <p className="sub" style={{ fontSize: "1.125rem" }}>{t("Choose an answer. Then say how sure you are, and the explanation appears.")}</p>
      : <Certainty value={level} onChange={lock} scored groupRef={certRef} hint={t("Tap one to lock in your answer. The explanation appears straight away.")} />}{err && <Fail m={err} />}
      <div className="rule acc" style={{ marginTop: 36, paddingTop: 10 }}>{session.user()?.scoring?.provisional && <p className="small">{said(session.user().scoring.line)}</p>}<strong>{t("Why a paper:")}</strong>{" "}{t("a paper is marked on your certainty as well as your answer, which shows where you are over-sure.")}</div>{exit}</aside></div>);
}
