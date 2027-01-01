import StateCard from "../ui/StateCard.jsx"; import { useEffect, useRef, useState } from "react"; import { api, session } from "../lib/api.js"; import { useNow, viewNow } from "../lib/now.js"; import { t, tn } from "../lib/i18n.js"; import { useAsync, useGround } from "../lib/hooks.js";
import { CAUSES, backLine, causeTag, commonest, returnLine, wordsOf } from "../lib/notebook.js"; import { answered, kindOf } from "../lib/session.js"; import { refreshBook, setBook } from "../lib/book.js"; import { Fail } from "../ui/parts.jsx"; import { AnswerBox } from "../ui/study.jsx"; import { Failed, Load } from "../ui/shellkit.jsx"; import { Chips, Go, Screen, Stats } from "../ui/screen.jsx"; import Md from "../ui/Md.jsx"; import Source from "../ui/Source.jsx"; import { ReportQuestion, Reported } from "../ui/Report.jsx";

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`), SURE = ["", "You were guessing.", "You were fairly sure.", "You were certain."];
const standing = e => (e.clearedAt ? t("Right twice in a row. It has left the book.") : e.correctStreak > 0 ? t("Right once since. Once more, and it leaves the book.") : t("Not yet answered correctly."));
// One entry as an open book: the question on the left, the answer on the right. An entry that is due is answered here and marked by the server. One that is not due, or is cleared, is only read, and nothing is recorded.
// The answer is not on the page at all until it is turned over.
export function Spread({ e, start, eve, second, onMarked, onReported }) {
  const card = e.type === "card", due = e.due && !e.clearedAt, closed = card && due && !eve, [live] = useState(due && !card), [pick, setPick] = useState(null), [shown, setShown] = useState(false), [got, setGot] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), id = useRef(uid()), right = useRef(), left = useRef(), words = p => <Md inline>{card ? p : wordsOf(e, p)}</Md>, [was] = useState(card ? e.typed : e.chosenAnswer);
  useEffect(() => { if (start) left.current?.focus({ preventScroll: true }); }, []); useEffect(() => { if (shown) right.current?.focus({ preventScroll: true }); }, [shown]);
  async function turn() {
    if (!live) return setShown(true); if (busy || !answered(e, pick)) return; setBusy(true); setErr("");
    try { const r = await api(`/mistakes/${e.id}/attempt`, { method: "POST", json: { id: id.current, chosen: kindOf(e) === "nat" ? Number(pick) : pick } }); setGot(r.right); setShown(true); onMarked(r.mistake); }
    catch (x) { if (x.code === "early") { setGot("early"); setShown(true); } else setErr(x.message); } setBusy(false);
  }
  return (<div className="bk-s"><div className="bk-p"><p className="bk-l">{e.topic} · {causeTag(e.cause)}</p><h2 ref={left} tabIndex={-1} className="ser"><Md inline>{e.question}</Md></h2>
      {card && !was ? <p className="bk-w">{t("You did not type an answer.")}</p> : <p className="bk-w"><b>{t("You answered")}</b> <s>{card ? was : words(was)}</s></p>}{card && e.missing && <p>{t("What was missing: {words}", { words: e.missing })}</p>}<p>{SURE[e.certainty] && `${t(SURE[e.certainty])} `}{standing(e)} {!e.clearedAt && backLine(e)}</p>
      {live && !shown && <AnswerBox item={e} pick={pick} onPick={p => { setPick(p); setErr(""); }} />}
      {closed && <div className="row"><Go tone={second ? "out" : undefined} href={`#app/session?new=1&only=mistakes&mistake=${e.id}`}>{t("Answer this card in a session")}</Go></div>}{!shown && !closed && <div className="row"><Go tone={second ? "out" : undefined} onClick={turn} busy={busy} disabled={live && !answered(e, pick)}>{live ? t("Answer, then turn over") : t("Recall, then turn over")}</Go></div>}{err && <Fail m={err} retry={turn} />}</div>
    <div className="bk-p" data-turned={shown || undefined}><h3 className="bk-l" ref={right} tabIndex={-1}>{t("The answer")}</h3>{!shown ? <p className="bk-q">{closed ? t("This card is due. Answer it from memory in a session; the answer stays hidden here until then.") : live ? t("Answer from memory. The page turns when you have chosen.") : t("Say it aloud before you look.")}</p>
      : <><p className="bk-a"><span className="hl">{words(e.answer)}</span></p>{live && got !== "early" && <p><b>{got ? t("Correct.") : t("Not quite.")}</b> {got ? "" : t("It stays in the book.")}</p>}{e.note && <p><b>{t("Next time:")}</b> {e.note}</p>}<Source src={e.src} />
        <p role="status">{e.clearedAt ? t("Right twice in a row. It has left the book.") : live && got !== "early" ? `${got ? t("Right once.") : ""} ${returnLine(e.retryAt)}`.trim() : `${t("Read only: it is not due yet, so nothing is recorded.")} ${returnLine(e.retryAt)}`}</p>{onReported && !card && <ReportQuestion item={e} onDone={onReported} />}</>}</div></div>);
}
export function Book({ data, eve, onChanged }) {
  const [items, setItems] = useState(data.items), [counts, setCounts] = useState(data.counts), [cause, setCause] = useState("all"), [at, setAt] = useState(0), [moved, setMoved] = useState(false);
  const shown = items.filter(e => cause === "all" || e.cause === cause), n = Math.min(at, Math.max(0, shown.length - 1)), e = shown[n], top = commonest(counts.byCause), main = counts.due > 0 && !eve, go = d => { setMoved(true); setAt(n + d); };
  // The entry takes what the server returned, and the counts are asked for again: neither is worked out here.
  const marked = m => { setItems(l => l.map(x => (x.id === m.id ? { ...x, ...m } : x))); api("/mistakes").then(d => { setCounts(d.counts); setBook(d.counts.open); }, () => { /* the last counts stand */ }); };
  if (!counts.total) return (<StateCard on="book" title={t("No mistakes yet")} line={t("The book fills itself.")} text={t("This book keeps each question you answer wrongly, with your reason and the day it returns. Wrong answers appear here automatically. Two right answers in a row clear one.")} action={!eve && <Go className="big" href="#app/practice">{t("Choose practice")}</Go>} />);
  return (<Screen title={t("Mistake book")} method="notebook" note={eve ? t("This is all there is to read today. Then close it.") : t("Every wrong answer comes here by itself. On the day before the exam, it is the only thing you are shown.")}>
    <>{main && <div className="row bk-m"><Go className="big" href="#app/session?only=mistakes">{t("Answer them as a session")}</Go><span>{tn(counts.due, "{n} mistake is due now.", "{n} mistakes are due now.")}</span></div>}<Chips className="chs flt" label={t("Filter by cause")} value={cause} onChange={c => { setCause(c); setAt(0); setMoved(false); }} options={[["all", t("All {n}", { n: counts.total })], ...CAUSES.map(c => [c.id, `${t(c.tag)} ${counts.byCause[c.id]}`])]} />
        <p className="sr" role="status">{tn(shown.length, "{n} entry shown", "{n} entries shown")}</p>
        {e ? <div className="bk"><Spread key={e.id} e={e} eve={eve} second={main} start={moved} onMarked={marked} onReported={onChanged && (() => onChanged(t("Reported. It is left out of your sessions, mock tests and mistake book. Marks already given do not change.")))} /><div className="bk-n"><button type="button" className="tk out" disabled={!n} onClick={() => go(-1)}>{t("Previous")}</button><b>{t("{n} of {total}", { n: n + 1, total: shown.length })}</b><button type="button" className="tk out" disabled={n + 1 >= shown.length} onClick={() => go(1)}>{t("Next")}</button></div></div>
          : <p>{t("No entry has this cause.")}</p>}
        <Stats items={[{ value: counts.open, label: tn(counts.open, "mistake open", "mistakes open") }, { value: counts.clearedThisWeek, label: t("cleared this week") }, top ? { value: t(top.cause.tag), label: t("most common cause, {n} of {total}", { n: top.n, total: counts.total }) } : { value: "–", label: t("most common cause, none named yet") }]} /></>
  </Screen>);
}
export default function Notebook() {
  const s = useAsync(() => api("/mistakes"), []), v = viewNow(session.user(), useNow()), eve = v.daysToExam === 1; useGround(eve ? "slate" : null);
  // After a report or its undoing the book is read again, and what happened is said once, where the focus goes.
  const [said, setSaid] = useState(""), told = useRef(), changed = words => { setSaid(words); refreshBook(); s.retry(); }; useEffect(() => { if (said && s.data) told.current?.focus({ preventScroll: true }); }, [said, s.data]);
  if (s.loading) return <Load>{t("Loading your mistake book…")}</Load>; if (s.error) return <Failed s={s} />;
  return <>{said && <p className="rq-t" ref={told} tabIndex={-1} role="status">{said}</p>}<Book data={s.data} eve={eve} onChanged={changed} /><Reported onUndo={() => changed(t("The report is undone. The question is back."))} /></>;
}
