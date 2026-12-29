import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { api, session } from "../lib/api.js";
import { said, t, tn } from "../lib/i18n.js";
import { useAsync, useGround } from "../lib/hooks.js";
import { Dialog, Fail } from "../ui/parts.jsx";
import { Flag, Ticket } from "../ui/ui.jsx";
import { PAUSED_LINE, progressLine, groupLines, routesLine, allowanceLine, resetLine, UPLOAD, coverageLine, readingLine, tooBig, retryLine, failureLine, retryLabel, stoppedBySetup, deckState, STATE_FLAG, NOTHING_READ, workingLine, nextTryLine } from "../lib/session.js";
import StateCard from "../ui/StateCard.jsx"; import { Chip, Go, Screen } from "../ui/screen.jsx"; import { Load, Chapters, Gaps } from "../ui/shellkit.jsx";

/* ---------- Materials ---------- */
const STAGE = ["Reading", "Summary", "Cards", "Ready"];
// A long file name keeps its beginning and its ending, so that the button stays a button.
const short = n => (n.length > 34 ? `${n.slice(0, 20)}…${n.slice(-12)}` : n);
function Materials() {
  const pick = useRef(); useGround("cream");
  const [tick, setTick] = useState(0), decks = useAsync(() => api("/decks"), [tick]), allow = useAsync(() => api("/allowance"), [tick]), zone = session.user()?.timezone, [file, setFile] = useState(null), [url, setUrl] = useState(""), [stage, setStage] = useState(-1), [err, setErr] = useState(""), [del, setDel] = useState(null), [busy, setBusy] = useState(false), [over, setOver] = useState(false), [formulas, setFormulas] = useState(false), [reading, setReading] = useState(null), [retry, setRetry] = useState(null), [clock, setClock] = useState(Date.now()), [gapsFor, setGapsFor] = useState(null), [info, setInfo] = useState("");
  useEffect(() => { if (!decks.data?.some(d => deckState(d) === "working")) return; const i = setInterval(() => setClock(Date.now()), 10_000); return () => clearInterval(i); }, [decks.data]);
  useEffect(() => { const s = io();
    s.on("job", e => { if (e.kind === "plan") return; if (e.stage === "retrying") return setRetry(e); setRetry(null); setReading(e.stage === "reading" ? e : null); if (e.stage === "choose" || e.stage === "paused" || e.stage === "confirm") { setStage(-1); setFile(null); setTick(x => x + 1); return; } if (e.stage === "failed") { setErr([said(e.error) || t("The upload failed."), !["service", "fault"].includes(e.cause) && t("Check the file or link, then try again.")].filter(Boolean).join(" ")); setStage(-1); setTick(x => x + 1); } else { setStage({ stored: 0, reading: 0, extracting: 0, summarising: 1, group: 1, cards: 2, checking: 2, tagging: 2, ready: 3 }[e.stage] ?? 0); if (e.stage === "ready") { setTick(x => x + 1); setFile(null); setUrl(""); } } });
    return () => s.disconnect(); }, []);
  async function send(body) { setErr(""); setInfo(""); setRetry(null); setStage(0); try { const out = await api("/upload", { method: "POST", body }); if (out?.duplicate) { setStage(-1); setFile(null); setTick(x => x + 1); setInfo(t("That file was added before (“{title}”). Its earlier results are shown, and no model call was made.", { title: out.title })); } } catch (x) { setErr(x.message); setStage(-1); } }
  const choose = () => pick.current.click(), makeable = !!file && !tooBig(file);
  const upload = () => { const fd = new FormData(); fd.append("file", file); if (formulas) fd.append("every", "1"); send(fd); };
  const drop = e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) setFile(f); }, working = stage >= 0 && stage < 3, empty = !working && decks.data?.length === 0;
  async function remove() { setBusy(true); try { await api(`/decks/${del._id}`, { method: "DELETE" }); setDel(null); setTick(x => x + 1); } catch (x) { setErr(x.message); setDel(null); } setBusy(false); }
  const allowed = allowanceLine(allow.data), stateOf = i => (stage === 3 || i < stage ? "done" : i === stage ? "now" : "wait"), words = { done: t("Done"), now: t("Now"), wait: t("Waiting") };
  const stops = <ol className="stops" aria-label={t("Upload stages")}>{STAGE.map((n, i) => <li key={n} data-state={stateOf(i)} aria-current={i === stage ? "step" : undefined}><b>{t(n)}</b><span>{words[stateOf(i)]}</span></li>)}</ol>;
  // The one place to add a file. The button chooses a file, then makes cards from it; while cards are being made it only says so.
  const adder = (<div className={"drop" + (over ? " over" : "")} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }} onDrop={drop}><h2 className="N">{t("Drop a file here")}</h2><div className="small" style={{ marginTop: 4 }}>{t("PDF, Word, PowerPoint, Excel, CSV, text, Markdown, PNG or JPEG, up to {mb} MB and {pages} pages.", { mb: UPLOAD.mb, pages: UPLOAD.pages })}</div>
      <input ref={pick} type="file" hidden accept={UPLOAD.accept} onChange={e => { if (e.target.files[0]) setFile(e.target.files[0]); e.target.value = ""; }} />
      {file && <p className="num" style={{ marginTop: 6 }}>{file.name} · {t("{size} MB", { size: (file.size / 1048576).toFixed(1) })}</p>}
      {tooBig(file) && <Fail m={tooBig(file)} />}
      {/\.pdf$/i.test(file?.name || "") && <label className="small" style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 44 }}><input type="checkbox" checked={formulas} onChange={e => setFormulas(e.target.checked)} />{t("Read every page with the model (uses more of your allowance)")}</label>}
      <div className="tk-wrap" style={{ marginTop: 14 }}><Ticket aria-busy={working || undefined} onClick={working ? undefined : makeable ? upload : choose}>{working ? t("Cards are being made") : makeable ? t("Make cards from {name}", { name: short(file.name) }) : t("Choose a file")}</Ticket></div>
      {makeable && !working && <button type="button" className="lk" onClick={choose}>{t("Choose another file")}</button>}
      <label htmlFor="u" className="fd" style={{ marginTop: 18 }}>{t("Or paste a YouTube link")}</label><input id="u" className="in" type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://" />
      <button type="button" className="lk" disabled={!url || working} onClick={() => { const fd = new FormData(); fd.append("url", url); send(fd); }} style={{ opacity: !url || working ? .5 : 1 }}>{t("Add video link")}</button></div>);
  return (<><Screen ground="soft" title={t("Materials")} method="materials" chips={allowed && <Chip tone="amber">{allowed}</Chip>}><div className="set"><section>
    <p>{t("Cards and questions are written from your own files. Delete a file and what was made from it goes too. Your answers to it go as well, and scores are recalculated.")}</p>
    {allowed && <p className="small" style={{ marginTop: 10 }}>{resetLine(allow.data.resetAt, zone)}{" "}{t("Reviews, the plan and tests already made do not use it.")}</p>}
    {empty ? <StateCard where={t("Materials")} icon="file" title={t("No files yet")} text={t("Questions are made only from your own notes. Add a file or a YouTube link to begin.")}>{adder}</StateCard> : adder}</section>
    <section><h2 className="lab acc">{t("Progress of your uploads")}</h2>
      {working ? <StateCard where={t("Materials")} title={t("Cards are being made")} text={t("You can leave this page. The file is marked ready here when it is done.")} action={<Go href="#app/today">{t("Go to Today")}</Go>}>{stops}</StateCard> : stops}
      <p className="small" role="status" style={{ marginTop: 8, minHeight: 24 }}>{stage < 0 ? t("Nothing is being processed.") : stage === 3 ? t("Ready to review.") : t("Now: {v1}.", { v1: t(STAGE[stage]).toLowerCase() })}{working && reading?.page && ` ${readingLine(reading)}`}{working && retry && ` ${retryLine(retry)}`}</p>
      {err && <Fail m={err} />}{info && <p className="small" role="status">{info}</p>}
      <div style={{ marginTop: 10 }}>{decks.loading ? <Load>{t("Loading…")}</Load> : decks.error ? <Fail m={decks.error} /> : !decks.data.length ? null :
        decks.data.map(d => { const state = deckState(d), ready = state === "ready" || state === "gaps", failed = d.status === "failed", waiting = d.status === "choose", paused = d.status === "paused", due = paused && (!d.pausedUntil || new Date(d.pausedUntil) <= new Date());
          return (<div key={d._id} className="mrow box"><div style={{ minWidth: 0 }}><div className="N">{d.title}</div>
            <div className="small">{ready ? `${tn(d.cards?.length || 0, "{n} card", "{n} cards")}, ${tn(d.mcqs?.length || 0, "{n} question", "{n} questions")}` : failed ? failureLine(d.failure) : paused ? `${t(PAUSED_LINE)} ${due ? t("The reset has passed; it will start again shortly.") : nextTryLine(d.pausedUntil, zone)}` : waiting ? t("Waiting for your choice") : state === "attention" ? t(NOTHING_READ) : `${t("Being prepared")}. ${workingLine(d, clock)}`}</div>
            {coverageLine(d.coverage) && <div className="small">{coverageLine(d.coverage)}</div>}{routesLine(d.coverage) && <div className="small">{routesLine(d.coverage)}</div>}{progressLine(d.progress) && <div className="small">{progressLine(d.progress)}</div>}{groupLines(d.progress, d.coverage?.unit).map(l => <div key={l} className="small">{l}</div>)}
            {d.solver?.dropped > 0 && <div className="small">{tn(d.solver.dropped, "{n} question was removed after a second check disagreed with the answer.", "{n} questions were removed after a second check disagreed with the answer.")}</div>}
            {waiting && d.chapters?.length > 0 && <Chapters deck={d} onSent={() => { setErr(""); setStage(0); setTick(x => x + 1); }} onError={setErr} />}
            {retryLabel(d, due) && <button type="button" className="lk" onClick={async () => { try { await api(`/decks/${d._id}/retry`, { method: "POST", json: {} }); setErr(""); setStage(0); setTick(x => x + 1); } catch (x) { setErr(x.message); } }}>{retryLabel(d, due)}</button>}{state === "gaps" && d.coverage?.routes?.failed > 0 && gapsFor !== d._id && <button type="button" className="lk" onClick={() => setGapsFor(d._id)}>{t("Read the pages that failed again")}</button>}{gapsFor === d._id && <Gaps deck={d} onCancel={() => setGapsFor(null)} onError={setErr} onSent={() => { setErr(""); setGapsFor(null); setStage(0); setTick(x => x + 1); }} />}{state === "gaps" && !(d.coverage?.routes?.failed > 0) && (d.progress?.error || stoppedBySetup(d)) && d.progress.done < d.progress.of && <button type="button" className="lk" onClick={async () => { try { await api(`/decks/${d._id}/retry`, { method: "POST", json: {} }); setErr(""); setStage(0); setTick(x => x + 1); } catch (x) { setErr(x.message); } }}>{stoppedBySetup(d) ? t("Check again") : t("Write the remaining parts")}</button>}{" "}
            <button type="button" className="lk" onClick={() => setDel(d)}>{t("Delete uploaded file")}</button></div>
            <Flag tone={state === "ready" ? "teal" : state === "attention" ? "err" : "amber"}>{t(STATE_FLAG[state])}</Flag></div>); })}</div></section></div></Screen>
    <Dialog open={!!del} title={t("Delete this uploaded file?")} confirm={t("Delete uploaded file")} cancel={t("Keep file")} danger busy={busy} onConfirm={remove} onCancel={() => setDel(null)}>
      <p>{t("This removes {title}, the {cards} and {questions} made from it, and the answers you gave to them. This cannot be undone.", { title: del?.title, cards: tn(del?.cards?.length || 0, "{n} card", "{n} cards"), questions: tn(del?.mcqs?.length || 0, "{n} question", "{n} questions") })}</p></Dialog></>);
}

export default Materials;
