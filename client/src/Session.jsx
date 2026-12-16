import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "./api.js"; import { t, tn } from "./i18n.js"; import { share } from "./rooms.js"; import { useAsync, useGround, useStepFocus } from "./hooks.js";
import { Answer, Certainty, Fail, Flashcard, Strip, edgeOn } from "./parts.jsx"; import { InkStamp, Skeleton, Stamp, Ticket, sz } from "./ui.jsx"; import { isStill } from "./nav.js";
import { answered, judge, kindOf, GRADES, byTopic, fmt, recalled, summarise } from "./session.js"; import Feedback from "./Feedback.jsx";
import Md from "./Md.jsx"; import Source from "./Source.jsx";

const KEY = "ff.session", HOW_SURE = ["You did not say how sure you were.", "You said you were guessing.", "You said you were fairly sure.", "You said you were certain."];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2));
const params = () => new URLSearchParams(location.hash.split("?")[1] || "");
// An answer saved on the explanation screen belongs to a question that is shown again on resume, so the log is cut back to the questions finished.
const readSaved = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.n < s.queue.length ? { ...s, log: s.log.slice(0, s.n) } : null; } catch { return null; } };
export const savedSession = readSaved; export const clearSavedSession = () => localStorage.removeItem(KEY);
const toToday = () => { location.hash = "#app/today"; };
const Count = ({ n, total, left }) => (<><div className="pcount"><div className="N" aria-hidden="true">{n + 1} / {total}</div><span className="E"><span className="hl" style={{ padding: "4px 8px", margin: 0 }}>{t("{n} min left", { n: left })}</span></span></div><Strip n={n} total={total} label={t("Question {v1} of {length}", { v1: n + 1, length: total })} /></>);

// Whether this learner likes to type before looking. Kept on the device; storage may be refused.
const recallFirst = on => { try { if (on === undefined) return localStorage.getItem("ff.typefirst") === "1"; localStorage.setItem("ff.typefirst", on ? "1" : ""); } catch { /* not kept */ } return false; };
export default function Session() {
  const p = params(), saved = useMemo(() => (p.has("new") ? null : readSaved()), []), [tick, setTick] = useState(0);
  const s = useAsync(() => (saved ? Promise.resolve(null) : api(`/session?minutes=${p.get("minutes") || 25}&mode=${p.get("mode") || "both"}${p.get("only") ? `&only=${p.get("only")}` : ""}`)), [tick]);
  if (!saved && s.loading) return <Skeleton label={t("Preparing your session…")} />;
  if (!saved && s.error) return <Fail m={s.error} retry={() => setTick(tick + 1)} />;
  const d = saved || s.data;
  if (!saved && !d.recall.length && !d.mixed.length) return (<div className="stack" style={{ maxWidth: 560 }}><h1 className="H h1" style={sz(40, 72)}>{t("Nothing due")}</h1><p className="sub">{t("No cards are due right now. Start mixed practice, or add study material.")}</p>
    <div className="row"><div className="tk-wrap" style={{ flex: "1 1 260px" }}><Ticket href="#app/practice">{t("Choose practice")}</Ticket></div><a className="lk" href="#app/materials">{t("Add study material")}</a></div></div>);
  const init = saved || { attempt: uid(), queue: [...d.recall.map(c => ({ ...c, kind: "recall" })), ...d.mixed.map(m => ({ ...m, kind: "mixed" }))], n: 0, log: [] };
  return <Run init={init} resumed={!!saved} />;
}

function Run({ init, resumed }) {
  const { attempt, queue } = init;
  const [n, setN] = useState(init.n), [log, setLog] = useState(init.log), [step, setStep] = useState("ask"), [mine, setMine] = useState(""), [typeFirst, setTypeFirst] = useState(() => recallFirst()), [level, setLevel] = useState(0);
  const [pick, setPick] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [note, setNote] = useState("");
  const [stamp, setStamp] = useState(""), [saved, setSaved] = useState(false), [stored, setStored] = useState("pending"), [status, setStatus] = useState(resumed ? t("Resumed where you stopped.") : "");
  const certRef = useRef(), turning = useRef(false), sent = useRef(false), item = queue[n], finished = n >= queue.length;
  useGround(finished ? "crimson" : null);
  const head = useStepFocus(`${n}-${step}-${finished}`);
  const left = Math.max(1, Math.round(queue.slice(n).reduce((s, x) => s + (x.kind === "recall" ? .8 : 2), 0)));
  const next = () => { setN(n + 1); setStep("ask"); setMine(""); setLevel(0); setPick(null); setErr(""); };
  const post = () => api("/results", { method: "POST", json: { attempt, topics: byTopic(log), answers: log, seen: queue.filter(x => x.kind === "mixed").map(x => ({ deck: x.deck, i: x.i })) } }).then(() => setStored("ok"), e => setStored(e.status === 409 ? "ok" : "failed")); // 409: this same submission is already being saved
  useEffect(() => { share(Math.min(n, queue.length), queue.length); }, [n]); // shared only with a study room the learner has joined
  useEffect(() => { // autosave after every finished item
    try { if (finished) localStorage.removeItem(KEY); else { localStorage.setItem(KEY, JSON.stringify({ attempt, queue, n, log })); setStatus(t("Saved on this device just now.")); } }
    catch { setStatus(t("Could not save on this device.")); }
  }, [n, log, finished]);
  useEffect(() => { if (finished && !sent.current) { sent.current = true; localStorage.setItem("ff.last", String(queue.length)); post(); } }, [finished]);
  useLayoutEffect(() => { if (finished) scrollTo({ top: 0, behavior: "instant" }); }, [finished]); // the result begins at the top of the page, with the stamp in view
  useEffect(() => { if (pick !== null && step === "ask" && kindOf(queue[n]) === "mcq") certRef.current?.focus({ preventScroll: false }); }, [pick === null]);

  async function recallLevel(l) { if (turning.current) return; turning.current = true; setLevel(l); await edgeOn(); turning.current = false; setStep("check"); } // the card turns over
  async function answer(grade, swiped) {
    setBusy(true); setErr("");
    try { await api("/review", { method: "POST", json: { deck: item.deck, card: item.id, grade, certainty: level, id: `${attempt}:${n}` } });
      setLog([...log, { topic: item.topic, level, right: recalled(grade), kind: "recall", deck: item.deck }]);
      if (!swiped && !isStill()) { setStamp(t(recalled(grade) ? GRADES[grade].label : "To revisit")); await new Promise(r => setTimeout(r, 260)); setStamp(""); } // the rating is stamped on the card before the next one arrives
      next(); }
    catch (e) { setErr(e.message); } setBusy(false);
  }
  // Tapping a level locks the answer in and shows the explanation straight away.
  const reveal = l => (typeFirst && !mine.trim() ? setErr(t("Type your answer first, or untick the box.")) : recallLevel(l));
  function lock(l) {
    if (!answered(item, pick)) return; setLevel(l); setErr("");
    const right = judge(item, pick); setLog([...log, { topic: item.topic, level: l, right, kind: "mixed", deck: item.deck, i: item.i, chosen: pick, type: kindOf(item) }]); setStep("review");
  }
  function chooseType(id) { setLog(l => l.map((x, k) => (k === l.length - 1 ? { ...x, errorType: id } : x))); }
  async function cont(why) {
    if (why) { try { await api("/reflections", { method: "POST", json: { text: why } }); } catch { /* kept off the server; the answer itself is already stored */ } }
    next();
  }
  async function saveNote() { localStorage.setItem("ff.note", note); try { await api("/reflections", { method: "POST", json: { text: note } }); } catch { /* kept on this device */ } setSaved(true); }
  const exit = <div style={{ marginTop: 20 }}><button type="button" className="lk" onClick={toToday}>{t("Save and exit session")}</button><p className="help" role="status" style={{ marginTop: 2 }}>{status}</p></div>;

  if (finished) {
    const recallLog = log.filter(x => x.kind === "recall"), mixedLog = log.filter(x => x.kind === "mixed"), sm = summarise(mixedLog);
    const confidentCards = recallLog.filter(x => !x.right && x.level >= 2).length, last = localStorage.getItem("ff.note"), rr = recallLog.filter(x => x.right).length;
    return (<div className="cols" style={{ "--a": "6fr", "--b": "5fr", "--gap": "72px" }}><section><InkStamp>{t("Session complete")}</InkStamp>
      <h1 ref={head} tabIndex={-1} className="H h1" style={{ ...sz(40, 96), marginTop: 14 }}>{mixedLog.length ? t("{right} of {total} right", { right: sm.right, total: sm.total }) : t("{right} of {total} remembered", { right: rr, total: recallLog.length })}</h1>
      <div className="N" style={{ fontSize: "2.75rem", marginTop: 6 }}>{mixedLog.length ? `${fmt(sm.score)} ${t("marks")}` : t("Recall only")}</div>
      {mixedLog.length > 0 && recallLog.length > 0 && <p className="sub" style={{ marginTop: 8 }}>{t("Recall: {right} of {total} remembered.", { right: rr, total: recallLog.length })}</p>}
      {stored === "failed" && <div style={{ marginTop: 14 }}><Fail m={t("Your results could not be saved, so they will not shape your plan.")} retry={() => { setStored("pending"); post(); }} /></div>}
      {last && <p className="small" style={{ marginTop: 14 }}>{t("Last time you wrote: {note}", { note: last })}</p>}
      <div className="field" style={{ marginTop: 18, maxWidth: 520 }}><label className="fd" htmlFor="note">{t("What was hardest today, and what will you change next?")}</label><textarea id="note" className="in" value={note} onChange={e => { setNote(e.target.value); setSaved(false); }} />
        <div><button type="button" className="lk" onClick={saveNote} disabled={!note.trim()} style={{ opacity: note.trim() ? 1 : .5 }}>{t("Save reflection")}</button>{saved && <span role="status" className="small"> {t("Saved.")}</span>}</div></div>
      <div className="tk-wrap" style={{ marginTop: 20 }}><Ticket href="#app/today">{t("Return to Today")}</Ticket></div></section>
      <section style={{ paddingTop: 34 }}>{mixedLog.length > 0 && <><h2 className="lab acc">{t("Certainty and accuracy")}</h2><div className="cal">{sm.by.map(b => <div key={b.level}><div className="N">{b.n ? t("{right} of {n}", { right: b.right, n: b.n }) : "–"}</div><div className="small">{t(b.label)}</div></div>)}</div><p className="small" style={{ marginTop: 8 }}>{t("Answers that were right, at each level of certainty.")}</p></>}
        {(sm.confidentWrong > 0 || confidentCards > 0) && <div className="rule acc" style={{ marginTop: 14, paddingTop: 8, borderTopColor: "#FEB914" }}><h2 className="lab acc" style={{ fontSize: "1.25rem" }}>{t("Confident errors")}</h2>
          <p style={{ fontSize: "1.0625rem" }}>{tn(sm.confidentWrong + confidentCards, "{n} answer you were sure about was incorrect.", "{n} answers you were sure about were incorrect.")} {confidentCards > 0 ? t("Cards return tomorrow and in a week.") : t("Questions like these return in later sessions.")}</p></div>}</section></div>);
  }

  if (item.kind === "recall") {
    if (step === "ask") return (<div key={n} className="cols q-in" style={{ "--a": "7fr", "--b": "4fr", "--gap": "72px" }}><section><Count n={n} total={queue.length} left={left} />
      <Flashcard side="front"><div className="qtopic">{t("Card · {topic}", { topic: item.topic })}</div><h1 ref={head} tabIndex={-1} className="qtext"><Md inline>{item.q}</Md></h1></Flashcard>
      <label className="row" style={{ marginTop: 20, gap: 10, minHeight: 44 }}><input type="checkbox" style={{ width: 24, height: 24 }} checked={typeFirst} onChange={e => { setTypeFirst(e.target.checked); recallFirst(e.target.checked); setErr(""); }} />{t("Type your answer first")}</label>
      {typeFirst && <div className="field" style={{ marginTop: 8, maxWidth: 760 }}><label className="fd" htmlFor="mine">{t("Your answer")}</label><textarea id="mine" className="in" value={mine} onChange={e => { setMine(e.target.value); setErr(""); }} /></div>}</section>
      <aside style={{ paddingTop: 88 }}><Certainty value={level} onChange={reveal} onSkip={() => reveal(0)} groupRef={certRef} hint={typeFirst ? t("Type your answer, then tap one. The card's answer appears when you choose.") : t("Say the answer to yourself, then tap one. The card's answer appears when you choose.")} />{err && <Fail m={err} />}
        <div className="rule acc" style={{ marginTop: 36, paddingTop: 10 }}><strong>{t("Why this card:")}</strong> {t("it is due. How soon it returns depends on your answer and how sure you were.")}</div>{exit}</aside></div>);
    return (<div key={n} className="cols q-in" style={{ "--a": "7fr", "--b": "4fr", "--gap": "72px" }}><section><Count n={n} total={queue.length} left={left} />
      <Flashcard side="back" onSwipe={busy ? undefined : way => answer(way > 0 ? 2 : 0, true)} right={t("Good")} left={t("Again")}><div className="qtopic">{t("Card · {topic}", { topic: item.topic })}</div><p className="qtext sm"><Md inline>{item.q}</Md></p>
      <div className="answer" style={{ marginTop: 22 }}><div className="lab acc" style={{ fontSize: "1.125rem" }}>{t("Answer")}</div><div className="a"><Md>{item.a}</Md></div><Source src={item.src} />{stamp && <Stamp tone="acc" role="status">{stamp}</Stamp>}{mine && <p className="small" style={{ marginTop: 6 }}>{t("Your answer")}: {mine}</p>}<p className="small">{t(HOW_SURE[level] || HOW_SURE[0])}</p></div></Flashcard><p className="small touch-only">{t("Swipe right for Good or left for Again, or use the buttons.")}</p></section>
      <aside style={{ paddingTop: 88 }}><h1 ref={head} tabIndex={-1} style={{ fontSize: "1.375rem" }}>{t("How well did you recall it?")}</h1>
        <div className="rl grades" role="group" aria-label={t("Rate your recall")}>{GRADES.map(g => <button type="button" key={g.grade} disabled={busy} onClick={() => answer(g.grade)} title={t(g.hint)}><span className="nm lb">{t(g.label)}</span><span className="small">{t(g.hint)}</span></button>)}</div>
        {err && <div style={{ marginTop: 14 }}><Fail m={err} /></div>}{exit}</aside></div>);
  }

  if (step === "ask") return (<div key={n} className="cols q-in" style={{ "--a": "7fr", "--b": "4fr", "--gap": "72px" }}><section><Count n={n} total={queue.length} left={left} />
    <div className="qtopic">{item.topic}</div><h1 ref={head} tabIndex={-1} className="qtext"><Md inline>{item.q}</Md></h1>
    <div style={{ marginTop: 26, maxWidth: 760 }}><Answer q={item} pick={pick} onPick={v => { setPick(v); setErr(""); }} /></div></section>
    <aside style={{ paddingTop: 88 }}>{!answered(item, pick) ? <p className="sub" style={{ fontSize: "1.125rem" }}>{t("Choose an answer. Then say how sure you are, and the explanation appears.")}</p>
      : <Certainty value={level} onChange={lock} onSkip={() => lock(0)} scored groupRef={certRef} hint={t("Tap one to lock in your answer. The explanation appears straight away. If you skip, the answer is not scored by certainty.")} />}{err && <Fail m={err} />}
      <div className="rule acc" style={{ marginTop: 36, paddingTop: 10 }}><strong>{t("Why this question:")}</strong> {t("the mixed set shuffles topics on purpose, so you choose the method yourself.")}</div>{exit}</aside></div>);

  return <Feedback item={item} pick={pick} level={level} n={n} total={queue.length} last={n + 1 === queue.length} headRef={head} onType={chooseType} onContinue={cont} />;
}
