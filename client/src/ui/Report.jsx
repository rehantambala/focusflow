import { useState } from "react"; import { api } from "../lib/api.js"; import { t } from "../lib/i18n.js"; import { useAsync } from "../lib/hooks.js"; import { refreshBook } from "../lib/book.js"; import { Chips } from "./screen.jsx"; import Md from "./Md.jsx";
// A question that is wrong can be reported with one of four reasons. It is then left out of this learner's sessions, mock tests and mistake book, and the report can be taken back.
export const REASONS = [["wrong", "Wrong answer"], ["not-in-notes", "Not in my notes"], ["unclear", "Unclear"], ["repeated", "Repeated"]];
const undo = id => api(`/reports/${id}`, { method: "DELETE" });
// onDone: the screen that holds the question takes it away itself (the mistake book); otherwise what happened is said here, with the way back.
export function ReportQuestion({ item, onDone }) {
  const [open, setOpen] = useState(false), [id, setId] = useState(null), [busy, setBusy] = useState(false), [said, setSaid] = useState("");
  const run = async work => { if (busy) return; setBusy(true); setSaid(""); try { await work(); refreshBook(); } catch (x) { setSaid(x.message); } setBusy(false); };
  const send = reason => run(async () => { const out = await api("/report", { method: "POST", json: { deck: item.deck, i: item.i, reason } }); if (onDone) return onDone(); setId(out.id); setOpen(false); setSaid(t("Reported. It is left out of your sessions, mock tests and mistake book. Marks already given do not change.")); });
  const back = () => run(async () => { await undo(id); setId(null); setSaid(t("The report is undone. The question is back.")); });
  return (<div className="rq">{id ? <button type="button" className="lk" disabled={busy} onClick={back}>{t("Undo the report")}</button> : <button type="button" className="lk" aria-expanded={open} onClick={() => { setOpen(!open); setSaid(""); }}>{t("This question is wrong")}</button>}
    {open && !id && <><p>{t("What is wrong with it? Your choice sends the report.")}</p><Chips label={t("What is wrong with it?")} value={null} onChange={send} options={REASONS.map(([k, words]) => [k, t(words)])} /></>}
    <p className="small" role="status">{said}</p></div>);
}
// The questions left out by a report, at the foot of the mistake book.
export function Reported({ onUndo }) {
  const s = useAsync(() => api("/reports"), []), [busy, setBusy] = useState(null), [err, setErr] = useState("");
  const back = async id => { if (busy) return; setBusy(id); setErr(""); try { await undo(id); onUndo(); } catch (x) { setErr(x.message); setBusy(null); } };
  if (s.error) return <p className="small" role="alert">{t("The questions you reported could not be loaded.")} <button type="button" className="lk" onClick={s.retry}>{t("Try again")}</button></p>;
  if (!s.data?.length) return null;
  return (<section className="rq-l"><h2 className="ser">{t("Questions you reported")}</h2><p>{t("They are left out of your sessions, mock tests and this book. Undo a report to bring a question back.")}</p>{err && <p role="alert">{err}</p>}
    <ul>{s.data.map(x => <li key={x.id}><div><b><Md inline>{x.question}</Md></b><p className="small">{[t((REASONS.find(([k]) => k === x.reason) || ["", "Reported"])[1]), x.title].join(". ")}</p></div><button type="button" className="lk" disabled={busy === x.id} aria-label={`${t("Undo the report")}: ${x.question}`} onClick={() => back(x.id)}>{t("Undo the report")}</button></li>)}</ul></section>);
}
