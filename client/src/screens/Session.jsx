import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api.js"; import { useStudyClock } from "../lib/now.js"; import { t } from "../lib/i18n.js"; import { share } from "../lib/rooms.js"; import { useAsync, useGround, useStepFocus } from "../lib/hooks.js";
import { Certainty, Fail, Flashcard, Strip, edgeOn } from "../ui/parts.jsx"; import { Skeleton, Stamp, Ticket, sz } from "../ui/ui.jsx"; import { isStill } from "../lib/nav.js";
import { answered, judge, kindOf, GRADES, byTopic, recalled } from "../lib/session.js"; import { CAUSES } from "../lib/notebook.js"; import { refreshBook } from "../lib/book.js"; import { fly } from "../theme/fly.js"; import { Question, Result } from "./Practice.jsx"; import { Go } from "../ui/screen.jsx";
import Md from "../ui/Md.jsx"; import Source from "../ui/Source.jsx";

const KEY = "ff.session", REDO = "ff.redo", HOW_SURE = ["You did not say how sure you were.", "You said you were guessing.", "You said you were fairly sure.", "You said you were certain."];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2));
const params = () => new URLSearchParams(location.hash.split("?")[1] || "");
// An answer saved on the explanation screen belongs to a question that is shown again on resume, so the log is cut back to the questions finished.
const readSaved = (key = KEY) => { try { const s = JSON.parse(localStorage.getItem(key)); return s && s.n < s.queue.length ? { ...s, log: s.log.slice(0, s.n) } : null; } catch { return null; } };
// Redoing mistakes is kept apart from an ordinary session, so that neither takes the place of the other. It is resumed only for the same choice of entries.
const savedRedo = which => { const s = readSaved(REDO); return s?.which === which ? s : null; };
export const savedSession = () => readSaved(); export const clearSavedSession = () => localStorage.removeItem(KEY);
const Count = ({ n, total, left }) => (<><div className="pcount"><div className="N" aria-hidden="true">{n + 1} / {total}</div><span className="E"><span className="hl" style={{ padding: "4px 8px", margin: 0 }}>{t("{n} min left", { n: left })}</span></span></div><Strip n={n} total={total} label={t("Question {v1} of {length}", { v1: n + 1, length: total })} /></>);

// Whether this learner likes to type before looking. Kept on the device; storage may be refused.
const recallFirst = on => { try { if (on === undefined) return localStorage.getItem("ff.typefirst") === "1"; localStorage.setItem("ff.typefirst", on ? "1" : ""); } catch { /* not kept */ } return false; };
export default function Session() {
  const p = params(), redo = p.get("only") === "mistakes" ? p.get("mistake") || "all" : p.get("only") === "short" ? "short" : null, saved = useMemo(() => (p.has("new") ? null : redo ? savedRedo(redo) : readSaved()), []), [tick, setTick] = useState(0);
  const s = useAsync(() => (saved ? Promise.resolve(null) : api(`/session?minutes=${p.get("minutes") || 25}&mode=${p.get("mode") || "both"}${p.get("kind") ? `&kind=${p.get("kind")}` : ""}${p.get("only") ? `&only=${p.get("only")}` : ""}${p.get("mistake") ? `&mistake=${p.get("mistake")}` : ""}`)), [tick]);
  if (!saved && s.loading) return <Skeleton label={t("Preparing your session…")} />;
  if (!saved && s.error) return <Fail m={s.error} retry={() => setTick(tick + 1)} />;
  const d = saved || s.data;
  if (!saved && !d.recall.length && !d.mixed.length && !d.mistakes?.length) return (<div className="stack" style={{ maxWidth: 560 }}><h1 className="H h1" style={sz(40, 72)}>{t("Nothing due")}</h1><p className="sub">{t("No cards are due right now. Start mixed practice, or add study material.")}</p>
    <div className="row"><div className="tk-wrap" style={{ flex: "1 1 260px" }}><Ticket href="#app/practice">{t("Choose practice")}</Ticket></div><a className="lk" href="#app/materials">{t("Add study material")}</a></div></div>);
  const init = saved || { which: redo, attempt: uid(), queue: [...(d.mistakes || []).map(m => ({ ...m, kind: "mixed" })), ...d.recall.map(c => ({ ...c, kind: "recall" })), ...d.mixed.map(m => ({ ...m, kind: "mixed" }))], n: 0, log: [] };
  return <Run init={init} resumed={!!saved} />;
}

function Run({ init, resumed }) {
  const { attempt, queue, which } = init, toBook = which && which !== "short", key = which ? REDO : KEY, clock = useStudyClock(init.spent), keep = o => localStorage.setItem(key, JSON.stringify({ attempt, queue, which, spent: clock(), ...o }));
  const [n, setN] = useState(init.n), [log, setLog] = useState(init.log), [step, setStep] = useState("ask"), [mine, setMine] = useState(""), [typeFirst, setTypeFirst] = useState(() => recallFirst()), [level, setLevel] = useState(0);
  const [pick, setPick] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [note, setNote] = useState("");
  const [stamp, setStamp] = useState(""), [saved, setSaved] = useState(false), [stored, setStored] = useState("pending"), [status, setStatus] = useState(resumed ? t("Resumed where you stopped.") : "");
  const turning = useRef(false), sent = useRef(false), [book, setBook] = useState(null), at = useRef(n), chain = useRef(Promise.resolve()), item = queue[n], finished = n >= queue.length;
  useGround(finished || item.kind === "mixed" ? "paper" : null);
  const head = useStepFocus(`${n}-${item?.kind === "recall" ? step : ""}-${finished}`); // marking a question leaves the focus where it is: the verdict is announced
  const left = Math.max(1, Math.round(queue.slice(n).reduce((s, x) => s + (x.kind === "recall" ? .8 : 2), 0)));
  const next = () => { setN(n + 1); setStep("ask"); setMine(""); setLevel(0); setPick(null); setErr(""); setBook(null); }; at.current = n;
  const post = () => api("/results", { method: "POST", json: { attempt, elapsed: clock(), topics: byTopic(log), answers: log, seen: queue.filter(x => x.kind === "mixed").map(x => ({ deck: x.deck, i: x.i })) } }).then(() => { setStored("ok"); return sendLate(); }, e => { if (e.code === "full") setErr(e.message); setStored(e.status === 409 && e.code !== "full" ? "ok" : "failed"); }); // 409: this same submission is already being saved, unless the account is full
  useEffect(() => { share(Math.min(n, queue.length), queue.length); }, [n]); // shared only with a study room the learner has joined
  useEffect(() => { // autosave after every finished item
    try { if (finished) localStorage.removeItem(key); else { keep({ n, log }); setStatus(t("Saved on this device just now.")); } }
    catch { setStatus(t("Could not save on this device.")); }
  }, [n, log, finished]);
  useEffect(() => { if (finished && !sent.current) { sent.current = true; localStorage.setItem("ff.last", String(queue.length)); post(); } }, [finished]);
  useLayoutEffect(() => { if (finished || item.kind === "mixed") scrollTo({ top: 0, behavior: "instant" }); }, [finished, n]); // the result and each question begin at the top of the page

  async function recallLevel(l) { if (turning.current) return; turning.current = true; setLevel(l); await edgeOn(); turning.current = false; setStep("check"); } // the card turns over
  async function answer(grade, swiped) {
    setBusy(true); setErr("");
    try { await api("/review", { method: "POST", json: { deck: item.deck, card: item.id, grade, certainty: level, id: `${attempt}:${n}` } });
      setLog([...log, { topic: item.topic, level, right: recalled(grade), kind: "recall", deck: item.deck }]);
      if (!swiped && !isStill()) { setStamp(t(recalled(grade) ? GRADES[grade].label : "To revisit")); await new Promise(r => setTimeout(r, 260)); setStamp(""); } // the rating is stamped on the card before the next one arrives
      next(); }
    catch (e) { setErr(e.message); } setBusy(false);
  }
  const reveal = l => (typeFirst && !mine.trim() ? setErr(t("Type your answer first, or untick the box.")) : recallLevel(l));
  // Saying how sure marks the answer. It is kept on the server at once, and a wrong one enters the notebook without a cause; the learner may name one after.
  // What is sent about one answer goes in order, and what comes back is shown only while its question is on the page.
  const inTurn = job => { const k = n; chain.current = chain.current.then(async () => { const got = await job().catch(e => ({ failed: true, why: e.code === "full" ? e.message : "" })); if (got && at.current === k) setBook(got); return got; }); return chain.current; };
  const tag = (k, more) => setLog(l => l.map((x, i) => (i === k ? { ...x, ...more } : x)));
  function check(l) { clock();
    if (!answered(item, pick) || step !== "ask") return; const right = judge(item, pick);
    setLevel(l); setStep("review"); setLog([...log, { topic: item.topic, level: l, right, kind: "mixed", deck: item.deck, i: item.i, chosen: pick, type: kindOf(item) }]);
    inTurn(async () => {
      if (item.mistake) return redone(l);
      await keepAnswer(l); if (right) return null;
      const { mistake } = await api("/mistakes", { method: "POST", json: { questionId: `${item.deck}:${item.i}` } }); fly(t("Into your mistake book"), document.querySelector(".op[aria-pressed=true],.op[aria-checked=true],.qz-f")); refreshBook(); return { retryAt: mistake.retryAt };
    }).then(got => { if (got?.failed && !right && !item.mistake) tag(n, { late: true }); });
  }
  const chosen = () => (kindOf(item) === "nat" ? Number(pick) : pick), keepAnswer = l => api("/answers", { method: "POST", json: { attempt, deck: item.deck, i: item.i, chosen: chosen(), level: l } });
  // A redo: the server marks what was chosen and changes the notebook, so it goes before the answer itself is kept. The id makes a repeat harmless. One that is not due yet is only kept as an answer.
  const redone = async l => { let got; setErr("");
    try { const { mistake: m, right } = await api(`/mistakes/${item.mistake}/attempt`, { method: "POST", json: { chosen: chosen(), id: `${attempt}-${n}` } }); got = right ? { cleared: !!m.clearedAt, streak: m.correctStreak, retryAt: m.retryAt } : { retryAt: m.retryAt }; }
    catch (e) { if (e.code !== "early") { setErr(e.message); return null; } got = { why: e.message }; }
    refreshBook(); await keepAnswer(l).catch(() => {}); return got; };
  // The cause and the note of a wrong answer. What cannot be sent now is sent once the session is stored.
  function name(more) {
    const k = n; tag(k, { ...more, ...(more.cause && { errorType: CAUSES.find(c => c.id === more.cause).type }) });
    inTurn(async () => { try { await api("/mistakes", { method: "POST", json: { questionId: `${item.deck}:${item.i}`, ...more } }); } catch { tag(k, { late: true }); } return null; });
  }
  const sendLate = () => Promise.all(log.filter(x => x.late && (x.cause || x.note)).map(x => api("/mistakes", { method: "POST", json: { questionId: `${x.deck}:${x.i}`, ...(x.cause && { cause: x.cause }), ...(x.note && { note: x.note }) } }).catch(() => {})));
  // Leaving from the result keeps the checked answer. After the last question it is asked again, because only a finished session is sent.
  const out = () => { location.hash = toBook ? "#app/notebook" : "#app/today"; };
  const exitChecked = () => { if (item.mistake && n + 1 === queue.length) { post(); localStorage.removeItem(key); return out(); } // the redo is already counted, so it is not asked again
    try { if (n + 1 < queue.length) keep({ n: n + 1, log }); } catch { /* the last autosave stands */ } out(); };
  async function saveNote() { localStorage.setItem("ff.note", note); try { await api("/reflections", { method: "POST", json: { text: note } }); } catch { /* kept on this device */ } setSaved(true); }
  const leave = go => <div style={{ marginTop: 20 }}><button type="button" className="lk" onClick={go}>{t("Save and exit session")}</button><p className="help" role="status" style={{ marginTop: 2 }}>{status}</p></div>, exit = leave(out);

  if (finished) {
    const last = localStorage.getItem("ff.note");
    return (<Result log={log.filter(x => x.kind === "mixed")} cards={log.filter(x => x.kind === "recall")} headRef={head} stored={stored} onRetry={() => { setErr(""); setStored("pending"); post(); }}>{err && <Fail m={err} />}
      <section className="box"><label className="lab acc" htmlFor="note">{t("What was hardest today, and what will you change next?")}</label><textarea id="note" className="in" value={note} onChange={e => { setNote(e.target.value); setSaved(false); }} />
        <div><button type="button" className="lk" onClick={saveNote} disabled={!note.trim()} style={{ opacity: note.trim() ? 1 : .5 }}>{t("Save reflection")}</button>{saved && <span role="status" className="small"> {t("Saved.")}</span>}</div>
        {last && <p className="small">{t("Last time you wrote: {note}", { note: last })}</p>}</section>
      <div className="row"><Go href={toBook ? "#app/notebook" : "#app/today"}>{toBook ? t("Return to the mistake book") : t("Return to Today")}</Go></div></Result>);
  }

  if (item.kind === "recall") {
    if (step === "ask") return (<div key={n} className="cols q-in" style={{ "--a": "7fr", "--b": "4fr", "--gap": "72px" }}><section><Count n={n} total={queue.length} left={left} />
      <Flashcard side="front"><div className="qtopic">{t("Card · {topic}", { topic: item.topic })}</div><h1 ref={head} tabIndex={-1} className="qtext"><Md inline>{item.q}</Md></h1></Flashcard>
      <label className="row" style={{ marginTop: 20, gap: 10, minHeight: 44 }}><input type="checkbox" style={{ width: 24, height: 24 }} checked={typeFirst} onChange={e => { setTypeFirst(e.target.checked); recallFirst(e.target.checked); setErr(""); }} />{t("Type your answer first")}</label>
      {typeFirst && <div className="field" style={{ marginTop: 8, maxWidth: 760 }}><label className="fd" htmlFor="mine">{t("Your answer")}</label><textarea id="mine" className="in" value={mine} onChange={e => { setMine(e.target.value); setErr(""); }} /></div>}</section>
      <aside style={{ paddingTop: 88 }}><Certainty value={level} onChange={reveal} onSkip={() => reveal(0)} hint={typeFirst ? t("Type your answer, then tap one. The card's answer appears when you choose.") : t("Say the answer to yourself, then tap one. The card's answer appears when you choose.")} />{err && <Fail m={err} />}
        <div className="rule acc" style={{ marginTop: 36, paddingTop: 10 }}><strong>{t("Why this card:")}</strong> {t("it is due. How soon it returns depends on your answer and how sure you were.")}</div>{exit}</aside></div>);
    return (<div key={n} className="cols q-in" style={{ "--a": "7fr", "--b": "4fr", "--gap": "72px" }}><section><Count n={n} total={queue.length} left={left} />
      <Flashcard side="back" onSwipe={busy ? undefined : way => answer(way > 0 ? 2 : 0, true)} right={t("Good")} left={t("Again")}><div className="qtopic">{t("Card · {topic}", { topic: item.topic })}</div><p className="qtext sm"><Md inline>{item.q}</Md></p>
      <div className="answer" style={{ marginTop: 22 }}><div className="lab acc" style={{ fontSize: "1.125rem" }}>{t("Answer")}</div><div className="a"><Md>{item.a}</Md></div><Source src={item.src} />{stamp && <Stamp tone="acc" role="status">{stamp}</Stamp>}{mine && <p className="small" style={{ marginTop: 6 }}>{t("Your answer")}: {mine}</p>}<p className="small">{t(HOW_SURE[level] || HOW_SURE[0])}</p></div></Flashcard><p className="small touch-only">{t("Swipe right for Good or left for Again, or use the buttons.")}</p></section>
      <aside style={{ paddingTop: 88 }}><h1 ref={head} tabIndex={-1} style={{ fontSize: "1.375rem" }}>{t("How well did you recall it?")}</h1>
        <div className="rl grades" role="group" aria-label={t("Rate your recall")}>{GRADES.map(g => <button type="button" key={g.grade} disabled={busy} onClick={() => answer(g.grade)} title={t(g.hint)}><span className="nm lb">{t(g.label)}</span><span className="small">{t(g.hint)}</span></button>)}</div>
        {err && <div style={{ marginTop: 14 }}><Fail m={err} /></div>}{exit}</aside></div>);
  }

  return (<><Question key={n} item={item} pick={pick} level={step === "review" ? level : 0} n={n} total={queue.length} left={left} last={n + 1 === queue.length} headRef={head} exit={step === "review" ? leave(exitChecked) : exit} book={book} cause={log[n]?.cause}
    onPick={setPick} onLevel={check} onCause={cause => name({ cause })} onNote={text => name({ note: text })} onNext={next} />{step === "review" && err && <Fail m={err} retry={() => inTurn(() => redone(level))} />}</>);
}
