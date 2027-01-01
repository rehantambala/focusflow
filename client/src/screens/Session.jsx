import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api.js"; import { useStudyClock } from "../lib/now.js"; import { t, tn } from "../lib/i18n.js"; import { share } from "../lib/rooms.js"; import { useFocusTimer } from "../lib/focustimer.js"; import { useAsync, useStepFocus } from "../lib/hooks.js";
import { Fail } from "../ui/parts.jsx"; import { Asked, Sheet, Sure, px } from "../ui/study.jsx"; import StateCard, { Failed, Preparing } from "../ui/StateCard.jsx";
import { answered, judge, kindOf, GRADES, byTopic, recalled } from "../lib/session.js"; import { CAUSES } from "../lib/notebook.js"; import { refreshBook } from "../lib/book.js"; import { fly } from "../theme/fly.js"; import { Question, Result } from "./Practice.jsx"; import { Go } from "../ui/screen.jsx";
import Md from "../ui/Md.jsx"; import Source from "../ui/Source.jsx";

const KEY = "ff.session", REDO = "ff.redo", HOW_SURE = ["You did not say how sure you were.", "You said you were guessing.", "You said you were fairly sure.", "You said you were certain."];
const VERDICT = { right: "Right", partly: "Partly right", wrong: "Wrong" }, NOT_CHECKED = { session: "The ten checks of this session are used, so you mark this yourself.", allowance: "Today’s allowance for the study agents is used up, so you mark this yourself.", failed: "Your answer could not be checked just now, so you mark this yourself." };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2));
const params = () => new URLSearchParams(location.hash.split("?")[1] || "");
// An answer saved on the explanation screen belongs to a question that is shown again on resume, so the log is cut back to the questions finished.
const readSaved = (key = KEY) => { try { const s = JSON.parse(localStorage.getItem(key)); return s && s.n < s.queue.length ? { ...s, log: s.log.slice(0, s.n) } : null; } catch { return null; } };
// Redoing mistakes is kept apart from an ordinary session, so that neither takes the place of the other. It is resumed only for the same choice of entries.
const savedRedo = which => { const s = readSaved(REDO); return s?.which === which ? s : null; };
// The saved session without the items whose file has been deleted: [what is left of it, or null, and whether nothing of it was left]. decks: the ids of the files there are.
export function sessionWithout(decks) {
  const s = readSaved(); if (!s || !Array.isArray(decks)) return [s, false];
  const rest = s.queue.slice(s.n).filter(x => decks.includes(x.deck)); if (rest.length === s.queue.length - s.n) return [s, false];
  if (!rest.length) { localStorage.removeItem(KEY); return [null, true]; }
  const next = { ...s, queue: [...s.queue.slice(0, s.n), ...rest] }; try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* the old one stands */ } return [next, false];
}
export const clearSavedSession = () => localStorage.removeItem(KEY);
// Whether this learner likes to type before looking. Kept on the device; storage may be refused.
const recallFirst = on => { try { if (on === undefined) return localStorage.getItem("ff.typefirst") === "1"; localStorage.setItem("ff.typefirst", on ? "1" : ""); } catch { /* not kept */ } return false; };
export default function Session() {
  const p = params(), redo = p.get("only") === "mistakes" ? p.get("mistake") || "all" : p.get("only") === "short" ? "short" : null, saved = useMemo(() => (p.has("new") ? null : redo ? savedRedo(redo) : readSaved()), []), [tick, setTick] = useState(0);
  const s = useAsync(() => (saved ? Promise.resolve(null) : api(`/session?minutes=${p.get("minutes") || 25}&mode=${p.get("mode") || "both"}${p.get("kind") ? `&kind=${p.get("kind")}` : ""}${p.get("only") ? `&only=${p.get("only")}` : ""}${p.get("mistake") ? `&mistake=${p.get("mistake")}` : ""}`)), [tick]);
  if (!saved && s.loading) return <Preparing />;
  if (!saved && s.error) return <Failed s={{ retry: () => setTick(tick + 1) }} />;
  const d = saved || s.data;
  if (!saved && !d.recall.length && !d.mixed.length && !d.mistakes?.length) return <StateCard on="done" title={t("Nothing due")} line={t("No cards are due right now.")} text={t("Start mixed practice, or add study material.")} action={<Go className="big" href="#app/practice">{t("Choose practice")}</Go>} link={<a className="lk" href="#app/materials">{t("Add study material")}</a>} />;
  const init = saved || { which: redo, attempt: uid(), queue: [...(d.mistakes || []).map(m => ({ kind: "mixed", ...m })), ...d.recall.map(c => ({ ...c, kind: "recall" })), ...d.mixed.map(m => ({ ...m, kind: "mixed" }))], n: 0, log: [] };
  return <Run init={init} resumed={!!saved} />;
}

function Run({ init, resumed }) {
  const { attempt, queue, which } = init, toBook = which && which !== "short", key = which ? REDO : KEY, clock = useStudyClock(init.spent), focus = useFocusTimer(init.spent), keep = o => localStorage.setItem(key, JSON.stringify({ attempt, queue, which, spent: clock(), ...o }));
  const [n, setN] = useState(init.n), [log, setLog] = useState(init.log), [step, setStep] = useState("ask"), [mine, setMine] = useState(""), [typeFirst, setTypeFirst] = useState(() => recallFirst()), [level, setLevel] = useState(0), [got, setGot] = useState(null), typing = typeFirst && queue.some(x => x.kind === "recall");
  const checks = useAsync(() => (typing ? api(`/allowance?attempt=${attempt}`).then(a => a.checks ?? null, () => null) : Promise.resolve(null)), [typing]), callsLeft = got?.left ?? checks.data;
  const [pick, setPick] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [note, setNote] = useState("");
  const [saved, setSaved] = useState(false), [stored, setStored] = useState("pending"), [status, setStatus] = useState(resumed ? t("Resumed where you stopped.") : "");
  const sent = useRef(false), [book, setBook] = useState(null), at = useRef(n), chain = useRef(Promise.resolve()), item = queue[n], finished = n >= queue.length;
  const head = useStepFocus(`${n}-${item?.kind === "recall" ? step : ""}-${finished}`); // the verdict on a question takes the focus itself (Practice.jsx)
  const left = Math.max(1, Math.round(queue.slice(n).reduce((s, x) => s + (x.kind === "recall" ? .8 : 2), 0)));
  const next = () => { setN(n + 1); setStep("ask"); setMine(""); setLevel(0); setGot(g => (g ? { left: g.left } : g)); setPick(null); setErr(""); setBook(null); }; at.current = n;
  const post = () => api("/results", { method: "POST", json: { attempt, elapsed: clock(), topics: byTopic(log), answers: log, seen: queue.filter(x => x.kind === "mixed").map(x => ({ deck: x.deck, i: x.i })) } }).then(() => { setStored("ok"); return sendLate(); }, e => { if (e.code === "full") setErr(e.message); setStored(e.status === 409 && e.code !== "full" ? "ok" : "failed"); }); // 409: this same submission is already being saved, unless the account is full
  useEffect(() => { share(Math.min(n, queue.length), queue.length); }, [n]); // shared only with a study room the learner has joined
  useEffect(() => { // autosave after every finished item
    try { if (finished) localStorage.removeItem(key); else { keep({ n, log }); setStatus(t("Saved on this device just now.")); } }
    catch { setStatus(t("Could not save on this device.")); }
  }, [n, log, finished]);
  useEffect(() => { if (finished && !sent.current) { sent.current = true; localStorage.setItem("ff.last", String(queue.length)); post(); } }, [finished]);
  useLayoutEffect(() => { if (finished || item.kind === "mixed") scrollTo({ top: 0, behavior: "instant" }); }, [finished, n]); // the result and each question begin at the top of the page

  async function answer(grade) {
    setBusy(true); setErr("");
    try { await api("/review", { method: "POST", json: { deck: item.deck, card: item.id, grade, certainty: level, id: showing } }); refreshBook();
      setLog([...log, { topic: item.topic, level, right: got?.verdict ? got.verdict === "right" : recalled(grade), kind: "recall", deck: item.deck, card: item.id }]);
      next(); }
    catch (e) { setErr(e.message); } setBusy(false);
  }
  // A typed answer is checked by the server before the sheet lifts. If it cannot be, the learner marks the card, as with one that is not typed.
  const showing = `${attempt}:${n}`;
  async function reveal(l) {
    if (busy) return; if (!typeFirst) { setLevel(l); return setStep("check"); } if (!mine.trim()) return setErr(t("Type your answer first, or untick the box."));
    setLevel(l); setBusy(true); setErr(""); let g;
    try { g = await api(`/cards/${item.deck}/${item.id}/check`, { method: "POST", json: { typed: mine, id: showing, level: l } }); } catch (e) { g = { verdict: null, why: "failed", left: callsLeft, full: e.code === "full" ? e.message : "" }; }
    setGot(g); setBusy(false); setStep("check"); if (g.verdict && g.verdict !== "right") refreshBook();
  }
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
      const { mistake } = await api("/mistakes", { method: "POST", json: { questionId: `${item.deck}:${item.i}` } }); fly(t("Into your mistake book"), document.querySelector(".op[aria-pressed=true],.nat")); refreshBook(); return { retryAt: mistake.retryAt };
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
  const leave = go => <div><button type="button" className="lk" onClick={go}>{t("Save and exit session")}</button><p className="help" role="status">{status}</p>{focus && <p className="help">{focus.line}</p>}{focus && <p className="focus-n" role="status">{focus.notice}</p>}</div>, exit = leave(out);

  if (finished) {
    const last = localStorage.getItem("ff.note");
    return (<Result log={log.filter(x => x.kind === "mixed")} cards={log.filter(x => x.kind === "recall")} attempt={attempt} headRef={head} stored={stored} onRetry={() => { setErr(""); setStored("pending"); post(); }} back={toBook ? { href: "#app/notebook", words: t("Return to the mistake book") } : { href: "#app/today", words: t("Return to Today") }}>
      <section className="box"><label className="lab acc" htmlFor="note">{t("What was hardest today, and what will you change next?")}</label><textarea id="note" className="in" value={note} onChange={e => { setNote(e.target.value); setSaved(false); }} />
        <div className="row"><Go tone="out" onClick={saveNote} disabled={!note.trim()}>{t("Save reflection")}</Go>{saved && <span role="status" className="small"> {t("Saved.")}</span>}</div>
        {last && <p className="small">{t("Last time you wrote: {note}", { note: last })}</p>}{err && <Fail m={err} />}</section></Result>);
  }

  if (item.kind === "recall") { const on = step === "check";
    return (<section key={n} className="q q-in"><div className="q-m"><Asked headRef={on ? undefined : head} why={item.why} words={item.q} kicker={`${item.topic}. ${t("Card {n} of {total}", { n: n + 1, total: queue.length })}.`} />
        {!on && <label className="rm row"><input type="checkbox" checked={typeFirst} onChange={e => { setTypeFirst(e.target.checked); recallFirst(e.target.checked); setErr(""); }} />{t("Type my answer and check it")}</label>}{!on && typeFirst && Number.isFinite(callsLeft) && <p className="help">{callsLeft > 0 ? tn(callsLeft, "{n} check by the model is left in this session. The same words or the same number need none.", "{n} checks by the model are left in this session. The same words or the same number need none.") : t("No checks by the model are left. Unless your words are the same as the answer, you mark it yourself.")}</p>}
        {typeFirst && !on && <div className="field"><label className="fd" htmlFor="mine">{t("Your answer")}</label><textarea id="mine" className="in" value={mine} maxLength={1000} readOnly={busy} onChange={e => { setMine(e.target.value); setErr(""); }} /></div>}
        <Sheet open={on} onLift={() => reveal(0)} label={t("Say it aloud, then lift the sheet")}><Md>{item.a}</Md><Source src={item.src} /></Sheet>{on && mine && <div className="sd-m"><p><b>{t("Your answer")}</b></p><p className="sd-t">{mine}</p>{got?.missing && <p><b>{t("What was missing: {words}", { words: got.missing })}</b></p>}</div>}<div className="q-f">{exit}<p className="small">{t("{n} min left", { n: left })}</p></div></div>
      <aside className="sd">{!on ? <><h2 className="ser" id="how-sure">{t("How sure are you?")}</h2><p id="sure-help">{t("Say the answer to yourself, then choose. The sheet lifts, and the card returns sooner or later by what you say.")}</p><Sure by="how-sure" describedBy="sure-help" keys disabled={busy} onChange={reveal} /><p className="sd-s" role="status">{busy ? t("Checking your answer…") : ""}</p></>
          : <><h2 className="ser" ref={head} tabIndex={-1} id={got?.verdict ? undefined : "how-well"}>{got?.verdict ? t(VERDICT[got.verdict]) : t("How well did you recall it?")}</h2>
            <p>{got?.verdict ? got.by === "app" ? t("Marked by the app: your words are the same as the answer.") : t("Marked by the model. It can be mistaken, so compare the two answers.") : got?.full || t(NOT_CHECKED[got?.why] || "You mark this yourself.")} {t(HOW_SURE[level] || HOW_SURE[0])}{got?.book?.retryAt && got.verdict !== "right" && ` ${t("It is in your mistake book.")}`}</p>{got?.verdict && <><h3 id="how-well">{t("How well did you recall it?")}</h3><p className="small">{t("The grade decides when the card returns. Choose another if it fits better.")}</p></>}<div className="sures" role="group" aria-labelledby="how-well">{GRADES.map(g => <button type="button" key={g.grade} className="sure" style={px([9, 16, 30, 50][g.grade])} disabled={busy} onClick={() => answer(g.grade)}><span>{t(g.label)}{got?.verdict && got.suggested === g.grade && <b className="tg">{t("Suggested")}</b>}<small>{t(g.hint)}</small></span></button>)}</div></>}
        {err && <Fail m={err} />}</aside></section>); }

  return (<Question key={n} item={item} pick={pick} level={step === "review" ? level : 0} n={n} total={queue.length} left={left} last={n + 1 === queue.length} headRef={head} exit={step === "review" ? leave(exitChecked) : exit} book={book} cause={log[n]?.cause}
    onPick={setPick} onLevel={check} onCause={cause => name({ cause })} onNote={text => name({ note: text })} onNext={next} problem={step === "review" && err && <Fail m={err} retry={() => inTurn(() => redone(level))} />} />);
}
