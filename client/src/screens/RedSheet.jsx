import { useEffect, useRef, useState } from "react"; import { api } from "../lib/api.js"; import { t, tn } from "../lib/i18n.js"; import { useAsync } from "../lib/hooks.js"; import { useStudyClock } from "../lib/now.js"; import { byTopic, recalled } from "../lib/session.js"; import { backOn } from "../lib/notebook.js";
import { Fail, Strip } from "../ui/parts.jsx"; import { Failed, Load } from "../ui/shellkit.jsx"; import { Box, Chip, Go, Screen, Stats } from "../ui/screen.jsx"; import Md from "../ui/Md.jsx"; import Source from "../ui/Source.jsx";

// The three ratings and what each is to the scheduler: 0 Again, 1 Hard, 2 Good (GRADES in lib/session.js).
const RATE = [{ grade: 0, label: "Missed it" }, { grade: 1, label: "Nearly" }, { grade: 2, label: "Knew it" }];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2));

export default function RedSheet() {
  const [round, setRound] = useState(0), s = useAsync(() => api("/session?mode=recall&minutes=25"), [round]);
  if (s.loading) return <Load>{t("Loading your cards…")}</Load>; if (s.error) return <Failed title={t("Red sheet")} s={s} />;
  return <Cards key={round} queue={s.data.recall} due={s.data.dueCount} again={() => setRound(round + 1)} />;
}
function Cards({ queue, due, again }) {
  const [n, setN] = useState(0), [open, setOpen] = useState(false), [rated, setRated] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(null), [done, setDone] = useState([]), [lost, setLost] = useState(false), clock = useStudyClock(), run = useRef(uid()), lift = useRef(), first = useRef(), nextRef = useRef(), head = useRef();
  const item = queue[n], total = queue.length;
  lift.current = () => { if (item && !open) setOpen(true); };
  useEffect(() => { const k = e => { if (e.key !== " " || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.target.closest?.("input,textarea,select,button,a,dialog")) return; if (!document.querySelector(".rs:not([data-open])")) return; e.preventDefault(); lift.current(); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  useEffect(() => { if (open) first.current?.focus({ preventScroll: true }); }, [open]);
  useEffect(() => { if (rated) nextRef.current?.querySelector("a,button")?.focus({ preventScroll: true }); }, [rated]);
  useEffect(() => { if (n) { head.current?.focus({ preventScroll: true }); scrollTo({ top: 0, behavior: "instant" }); } }, [n]);
  async function rate(grade) {
    if (busy || rated) return; setBusy(true); setErr(null);
    try { const out = await api("/review", { method: "POST", json: { deck: item.deck, card: item.id, grade, certainty: 0, id: `${run.current}:${n}` } }); setRated({ grade, due: out.due }); setDone(d => [...d, { topic: item.topic, level: 0, right: recalled(grade), kind: "recall", deck: item.deck, grade }]); }
    catch (e) { setErr({ m: e.message, grade }); } setBusy(false);
  }
  // A finished round is stored as the cards of a session are, so that it counts in Progress and in the week.
  const store = () => api("/results", { method: "POST", json: { attempt: run.current, elapsed: clock(), topics: byTopic(done), answers: done } }).then(() => setLost(false), e => setLost(e.status !== 409 || e.code === "full"));
  useEffect(() => { if (total && n === total) store(); }, [n]);
  const next = () => { clock(); setN(n + 1); setOpen(false); setRated(null); setErr(null); };
  const frame = (chips, body) => <Screen ground="crimson" title={t("Red sheet")} method="redsheet" chips={chips} note={t("Think first. Then lift the sheet.")}>{body}</Screen>;
  if (!total) return frame(null, <Box title={t("Nothing due")}><p>{t("No cards are due right now. Start mixed practice, or add study material.")}</p><div className="row"><Go tone="amber" href="#app/practice">{t("Choose practice")}</Go><a className="lk" href="#app/materials">{t("Add study material")}</a></div></Box>);
  if (!item) return frame(null, <><h2 ref={head} tabIndex={-1} className="qz-q">{tn(total, "{n} card reviewed", "{n} cards reviewed")}</h2><Stats items={RATE.map(r => ({ label: t(r.label), value: done.filter(x => x.grade === r.grade).length }))} />
    {lost && <Fail m={t("Your results could not be saved, so they will not shape your plan.")} retry={store} />}<div className="row">{due > total && <Go tone="amber" onClick={again}>{t("Review more due cards")}</Go>}<Go tone={due > total ? "" : "amber"} href="#app/practice">{t("Return to Practice")}</Go></div></>);
  const count = t("Card {n} of {total}", { n: n + 1, total });
  return frame(<Chip tone="cream">{count}</Chip>, <div className="qz" key={n}><Strip n={rated ? n + 1 : n} total={total} label={count} />
    <div className="rs box" data-open={open || undefined}><p className="lab acc">{item.topic}</p><h2 ref={head} tabIndex={-1} className="qz-q"><Md inline>{item.q}</Md></h2>
      <div className="field"><label className="fd" htmlFor="rs-in">{t("Say it aloud or write it first (optional)")}</label><input id="rs-in" className="in" autoComplete="off" /></div>
      {/* The answer is put on the page only when the sheet is lifted, so that no reader, search or selection can find it before. */}
      <div className="rs-an">{open && <div className="rs-tx"><Md>{item.a}</Md><Source src={item.src} /></div>}<div className="film" aria-hidden="true"><span>{t("Answer under the sheet")}</span></div></div>
      {!open ? <div className="row rs-go"><Go tone="amber" onClick={() => setOpen(true)}>{t("Lift the sheet")}</Go><span className="kb"><kbd>{t("Space")}</kbd> {t("also lifts it")}</span></div>
        : <div className="chs" role="group" aria-label={t("How did you do?")}>{RATE.map((r, i) => <button type="button" key={r.grade} ref={i ? undefined : first} className="chp" aria-pressed={rated?.grade === r.grade} aria-disabled={!!rated || busy || undefined} onClick={() => rate(r.grade)}>{t(r.label)}</button>)}</div>}
      <p className="rs-fb" role="status">{rated ? backOn(rated.due) : ""}</p>{err && <Fail m={err.m} retry={() => rate(err.grade)} />}
      {rated && <div ref={nextRef}><Go tone="amber" onClick={next}>{n + 1 === total ? t("Finish") : t("Next card")}</Go></div>}</div></div>);
}
