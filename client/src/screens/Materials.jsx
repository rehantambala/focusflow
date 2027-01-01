import { useEffect, useRef, useState } from "react"; import { api, session } from "../lib/api.js"; import { said, t, tn } from "../lib/i18n.js"; import { useAsync } from "../lib/hooks.js"; import { addUploads, queue, watchJobs, ENDS } from "../lib/uploads.js";
import { PAUSED_LINE, progressLine, groupLines, routesLine, allowanceLine, resetLine, UPLOAD, coverageLine, readingLine, tooBig, retryLine, failureLine, retryLabel, stoppedBySetup, deckState, STATE_FLAG, NOTHING_READ, workingLine, nextTryLine } from "../lib/session.js";
import { Dialog, Fail } from "../ui/parts.jsx"; import { Chip, Go, Screen } from "../ui/screen.jsx"; import { Load, Chapters, Gaps } from "../ui/shellkit.jsx";

/* ---------- Materials: hand over files, and follow each while it is read. The queue of files is lib/uploads.js. ---------- */
const LINES = [100, 92, 97, 70, 100, 88, 95, 54], WRITING = ["summarising", "group", "cards", "checking", "tagging"];
const at = ms => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
// A page of writing, marked from the top as far as the pages have been read. of 100.
const Page = ({ read }) => <div className="ln" aria-hidden="true">{LINES.map((w, i) => <i key={i} style={{ "--l": `${w}%`, "--p": Math.max(0, Math.min(100, (read - i * 12.5) * 8)) }} />)}</div>;
const readOf = e => (!e ? 0 : WRITING.includes(e.stage) ? 100 : e.page && e.of ? Math.min(100, e.page / e.of * 100) : 0);
const stageLine = e => (e?.stage === "retrying" ? retryLine(e) : WRITING.includes(e?.stage) ? t("Every page is read. Cards are being made.") : readingLine(e) || t("Being prepared"));

function Drop({ onFiles, onLink }) {
  const pick = useRef(), [over, setOver] = useState(false), [every, setEvery] = useState(false), [hand, setHand] = useState(false), [url, setUrl] = useState(""), take = list => onFiles([...(list || [])], every, hand);
  return (<li className="mrow drop dk" data-over={over || undefined} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }} onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}>
    <h2 className="ser">{t("Place your files here, several at once")}</h2><p>{t("PDF, Word, PowerPoint, Excel, CSV, text, Markdown, PNG or JPEG, up to {mb} MB and {pages} pages.", { mb: UPLOAD.mb, pages: UPLOAD.pages })}</p>
    <input ref={pick} type="file" multiple hidden accept={UPLOAD.accept} onChange={e => { take(e.target.files); e.target.value = ""; }} />
    <label className="ck"><input type="checkbox" checked={every} onChange={e => setEvery(e.target.checked)} />{t("Read every page with the model (uses more of your allowance)")}</label>
    <label className="ck"><input type="checkbox" checked={hand} onChange={e => setHand(e.target.checked)} aria-describedby="hand-help" />{t("These are handwritten notes")}</label><p id="hand-help" className="small">{t("For PDF, PNG and JPEG. The model reads every page, and you check the text before any card is written.")}</p>
    <div className="row"><Go onClick={() => pick.current.click()}>{t("Choose files")}</Go></div>
    <form onSubmit={e => { e.preventDefault(); if (url.trim()) { onLink(url.trim()); setUrl(""); } }}><label htmlFor="u" className="fd">{t("Or paste a YouTube link")}</label><input id="u" className="in" type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://" /><button className="lk" disabled={!url.trim()}>{t("Add video link")}</button></form></li>);
}
// A file that has no deck on the page yet: waiting, on its way, being read, or refused with the reason.
function Queued({ x, held }) {
  const line = { waiting: held ? t("Waiting to be sent.") : t("Waiting. Two files are read at a time."), sending: t("Being sent."), reading: stageLine(x), same: t("That file was added before (“{title}”). Its earlier results are shown, and no model call was made.", { title: x.title }), failed: x.error }[x.state];
  return (<li className="mrow" data-state={x.state}><Page read={x.state === "reading" ? readOf(x) : 0} /><h2 className="ser">{x.name}</h2><p className="st" role={x.state === "failed" ? "alert" : undefined}>{line}</p>
    {!["sending", "reading"].includes(x.state) && <div className="row">{x.state === "failed" && !tooBig(x.file) && <button type="button" className="lk" onClick={() => queue.again(x.key)}>{t("Try again")}</button>}<button type="button" className="lk" onClick={() => queue.remove(x.key)}>{x.state === "same" ? t("Close") : t("Remove")}</button></div>}</li>);
}
// A video without captions: the learner's own notes are read in its place, and the empty upload goes once they are accepted.
function Paste({ d, onSent }) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), id = `paste-${d._id}`;
  async function send(e) { e.preventDefault(); if (busy || !text.trim()) return; setBusy(true); setErr("");
    try { const body = new FormData(); body.append("text", text); await api("/upload", { method: "POST", body }); await api(`/decks/${d._id}`, { method: "DELETE" }).catch(() => { /* it can still be deleted by hand */ }); onSent(); }
    catch (x) { setErr(x.message); setBusy(false); } }
  return (<form onSubmit={send}><label className="fd" htmlFor={id}>{t("Your notes on this video")}</label><textarea id={id} className="in" value={text} maxLength={100000} onChange={e => { setText(e.target.value); setErr(""); }} /><p className="help">{t("At least {n} characters.", { n: 200 })}</p>{err && <Fail m={err} />}
    <Go type="submit" busy={busy} disabled={!text.trim()}>{t("Make cards from these notes")}</Go></form>);
}
// What reading every page with the model would cost, and the learner's answer.
function Cost({ d, onSent, onError }) {
  const [busy, setBusy] = useState(false), n = d.ask || {}, send = async every => { setBusy(true); try { await api(`/decks/${d._id}/every`, { method: "POST", json: { every } }); onSent(); } catch (e) { onError(e.message); } setBusy(false); };
  return (<div className="cost"><p className="small">{d.handwritten ? t("Handwriting is read by the model, page by page. This file needs about {calls} model calls.", { calls: n.calls }) : t("Reading every page with the model needs about {calls} model calls for this file. With the reading already made here it needs about {without}.", { calls: n.calls, without: n.without })}</p>
    <div className="row"><Go busy={busy} onClick={() => send(true)}>{t("Read with the model")}</Go>{!d.handwritten && <button type="button" className="lk" disabled={busy} onClick={() => send(false)}>{t("Use the reading made here")}</button>}</div></div>);
}
function Deck({ d, e, clock, zone, act, onDelete }) {
  const [gaps, setGaps] = useState(false), [err, setErr] = useState(""), state = deckState(d), made = state === "ready" || state === "gaps", failed = d.status === "failed", paused = d.status === "paused", due = paused && (!d.pausedUntil || new Date(d.pausedUntil) <= new Date()), missed = d.coverage?.routes?.failed > 0;
  const again = async () => { setErr(""); try { await api(`/decks/${d._id}/retry`, { method: "POST", json: {} }); act(); } catch (x) { setErr(x.message); } }, c = d.coverage, read = made ? (c?.unit && c.total ? c.covered / c.total * 100 : 100) : state === "working" ? readOf(e) : state === "check" ? 100 : 0;
  const line = made ? `${tn(d.cards?.length || 0, "{n} card", "{n} cards")}, ${tn(d.mcqs?.length || 0, "{n} question", "{n} questions")}` : failed ? failureLine(d.failure) : paused ? `${t(PAUSED_LINE)} ${due ? t("The reset has passed; it will start again shortly.") : nextTryLine(d.pausedUntil, zone)}` : state === "choose" ? t("Waiting for your choice") : state === "check" ? t("Every page is read. Compare each with its text, and the cards are written next.") : state === "attention" ? t(NOTHING_READ) : `${stageLine(e)} ${workingLine(d, clock)}`;
  return (<li className="mrow" data-state={state}><Page read={read} /><h2 className="ser">{d.title}</h2><p className="st"><b>{t(STATE_FLAG[d.status === "confirm" ? "confirm" : state])}.</b> {line}</p>
    {[coverageLine(d.coverage), routesLine(d.coverage), progressLine(d.progress), ...groupLines(d.progress, d.coverage?.unit), d.solver?.dropped > 0 && tn(d.solver.dropped, "{n} question was removed after a second check disagreed with the answer.", "{n} questions were removed after a second check disagreed with the answer.")].filter(Boolean).map(l => <p key={l} className="small">{l}</p>)}
    {d.status === "choose" && d.chapters?.length > 0 && <Chapters deck={d} onSent={act} onError={setErr} />}{failed && d.failure?.cause === "no_captions" && <Paste d={d} onSent={act} />}{d.status === "confirm" && <Cost d={d} onSent={act} onError={setErr} />}{gaps && <Gaps deck={d} onCancel={() => setGaps(false)} onError={setErr} onSent={() => { setGaps(false); act(); }} />}{err && <Fail m={err} />}
    <div className="row">{state === "check" && <Go href={`#app/check?deck=${d._id}`}>{t("Check what we read")}</Go>}{made && <Go href="#app/learn" onClick={() => { try { sessionStorage.setItem("ff.learn", d._id); } catch { /* the first upload is shown */ } }}>{t("Learn from it")}</Go>}{retryLabel(d, due) && <button type="button" className="lk" onClick={again}>{retryLabel(d, due)}</button>}
      {state === "gaps" && missed && !gaps && <button type="button" className="lk" onClick={() => setGaps(true)}>{t("Read the pages that failed again")}</button>}{state === "gaps" && !missed && (d.progress?.error || d.progress?.failed?.length > 0) && d.progress.done < d.progress.of && <button type="button" className="lk" onClick={again}>{stoppedBySetup(d) ? t("Check again") : t("Write the remaining parts")}</button>}
      <button type="button" className="lk" aria-label={t("Delete uploaded file: {title}", { title: d.title })} onClick={() => onDelete(d)}>{t("Delete")}</button></div></li>);
}
export default function Materials() {
  const [tick, setTick] = useState(0), decks = useAsync(() => api("/decks"), [tick]), allow = useAsync(() => api("/allowance"), [tick]), zone = session.user()?.timezone, kept = useRef(null), [q, setQ] = useState({ items: [], held: null }), [jobs, setJobs] = useState({}), [told, setTold] = useState(""), [err, setErr] = useState(""), [del, setDel] = useState(null), [busy, setBusy] = useState(false), [clock, setClock] = useState(Date.now());
  if (decks.data) kept.current = decks.data; const list = kept.current || [], again = () => setTick(x => x + 1), working = list.some(d => deckState(d) === "working"), titles = useRef({}); titles.current = Object.fromEntries(list.map(d => [d._id, d.title]));
  useEffect(() => { if (!working) return; const i = setInterval(() => setClock(Date.now()), 10_000); return () => clearInterval(i); }, [working]);
  useEffect(() => queue.subscribe(setQ), []); useEffect(() => { if (decks.data) queue.settle(decks.data); }, [decks.data]);
  // Each event is about one file, by its deck id. When the work on it ends, the list is read again, and the end is said once.
  useEffect(() => watchJobs(e => { setJobs(j => ({ ...j, [e.id]: { ...j[e.id], wait: undefined, ...e } })); if (!ENDS.includes(e.stage)) return; again(); const title = titles.current[e.id]; if (e.stage === "ready") setTold(title ? t("{title} is ready.", { title }) : t("A file is ready.")); else if (e.stage === "check") setTold(title ? t("{title} is read. Check its text before the cards are written.", { title }) : t("A file is read. Check its text before the cards are written.")); else if (e.stage === "failed") setTold(said(e.error) || t("The upload failed.")); }), []);
  const ids = q.items.map(x => x.id).filter(Boolean).join(); useEffect(() => { if (ids) again(); }, [ids]); // a file that was taken in has a deck from then on
  const add = (files, every, hand) => { setErr(""); setTold(""); if (files.length) addUploads(files.map(f => ({ name: f.name, file: f, error: tooBig(f), every: every && /\.(pdf|png|jpe?g)$/i.test(f.name), byHand: hand && /\.(pdf|png|jpe?g)$/i.test(f.name) }))); }, link = url => { setErr(""); addUploads([{ name: url, url }]); };
  async function remove() { setBusy(true); try { await api(`/decks/${del._id}`, { method: "DELETE" }); setDel(null); again(); } catch (x) { setErr(x.message); setDel(null); } setBusy(false); }
  const allowed = allowanceLine(allow.data), have = new Set(list.map(d => d._id)), waiting = q.items.filter(x => !have.has(x.id)), held = q.held;
  return (<><Screen title={t("Hand over your notes")} method="materials" note={t("Each page is marked as it is read. You may leave; reading continues.")} chips={allowed && <Chip tone="mark">{allowed}</Chip>}>
    <div role="status">{told && <p>{told}</p>}{held && waiting.length > 0 && <p className="note"><b>{held.why}</b> {held.timed ? t("The files that wait are kept here and sent again at {time}. Keep FocusFlow open until then.", { time: at(held.until) }) : t("The files that wait are kept here and sent in turn.")}</p>}</div>{err && <Fail m={err} />}
    <ul className="mt"><Drop onFiles={add} onLink={link} />{waiting.map(x => <Queued key={"q" + x.key} x={x} held={held} />)}{list.map(d => <Deck key={d._id} d={d} e={jobs[d._id]} clock={clock} zone={zone} act={again} onDelete={setDel} />)}</ul>
    {!decks.data && !kept.current && (decks.loading ? <Load>{t("Loading…")}</Load> : <Fail m={decks.error} retry={decks.retry} />)}
    <p className="small">{t("Cards and questions are written from your own files. Delete a file and what was made from it goes too. Your answers to it go as well, and scores are recalculated.")}{allowed && ` ${resetLine(allow.data.resetAt, zone)} ${t("Reviews, the plan and tests already made do not use it.")}`}</p></Screen>
    <Dialog open={!!del} title={t("Delete this uploaded file?")} confirm={t("Delete uploaded file")} cancel={t("Keep file")} danger busy={busy} onConfirm={remove} onCancel={() => setDel(null)}>
      <p>{t("This removes {title}, the {cards} and {questions} made from it, and the answers you gave to them. This cannot be undone.", { title: del?.title, cards: tn(del?.cards?.length || 0, "{n} card", "{n} cards"), questions: tn(del?.mcqs?.length || 0, "{n} question", "{n} questions") })}</p></Dialog></>);
}
