import { useEffect, useMemo, useState } from "react"; import { api } from "../lib/api.js"; import { t, tn } from "../lib/i18n.js"; import { useAsync, useStepFocus } from "../lib/hooks.js"; import { dropPlace, keepPlace, placeIn, problemLines } from "../lib/checking.js";
import { Fail } from "../ui/parts.jsx"; import { Load } from "../ui/shellkit.jsx"; import StateCard, { Failed } from "../ui/StateCard.jsx"; import { Go, Screen } from "../ui/screen.jsx";

/* ---------- Check what we read: each page of a handwritten file beside its text, before any card is written. ---------- */
const toMaterials = () => { location.hash = "#app/materials"; };
export default function Check() {
  const id = useMemo(() => new URLSearchParams(location.hash.split("?")[1] || "").get("deck") || "", []), s = useAsync(() => api(`/decks/${encodeURIComponent(id)}/check`), [id]);
  if (s.loading) return <Load>{t("Loading…")}</Load>;
  if (s.error) return navigator.onLine === false ? <Failed s={s} /> : (<StateCard alert on="notes" title={t("Nothing to check here")} line={t("This file is not waiting to be checked.")} text={t("It may have been checked already. Materials shows how far each file has come.")} action={<Go className="big" href="#app/materials">{t("Open Materials")}</Go>} />);
  return <Pages id={id} title={s.data.title} pages={s.data.pages} calls={s.data.rereadCalls} />;
}
// One page at a time. "Use this text" keeps the page on the server and opens the next; after the last one the cards are written. What is typed but not yet kept stays on this device.
function Pages({ id, title, pages, calls }) {
  const [k, setK] = useState(() => placeIn(localStorage, id, pages)), [done, setDone] = useState(() => new Set(pages.filter(p => p.checked).map(p => p.n))), p = pages[k], head = useStepFocus(k), turn = to => { setK(to); scrollTo({ top: 0, behavior: "instant" }); };
  return (<Screen size="small" title={t("Check what we read")} note={t("Handwriting is easily misread. Compare each page with its text and correct the text. Cards are written only from what you leave here.")}>
    <p className="small">{title}. {t("Pages checked: {n} of {total}.", { n: done.size, total: pages.length })}</p>
    {calls > 0 && <Reread id={id} calls={calls} />}
    <One key={p.n} id={id} p={p} k={k} of={pages.length} head={head} onBack={() => turn(k - 1)} onNext={() => turn(k + 1)} onKept={() => setDone(d => new Set([...d, p.n]))} /></Screen>);
}
// calls: given only when the text came from the local reader, which misreads handwriting. The model can still read the file; the whole text is then replaced.
function Reread({ id, calls }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const go = async () => { setBusy(true); setErr(""); try { await api(`/decks/${id}/every`, { method: "POST", json: { every: true } }); dropPlace(localStorage); return toMaterials(); } catch (e) { setErr(e.message); } setBusy(false); };
  return (<section className="box reread"><p><strong>{t("This text comes from a simple reader, not from the model.")}</strong> {t("That reading is often wrong for handwriting.")} {tn(calls, "Reading it needs about {n} model call. The text of every page is replaced, with your corrections so far.", "Reading it needs about {n} model calls. The text of every page is replaced, with your corrections so far.")}</p>{err && <Fail m={err} />}<div className="row"><Go busy={busy} onClick={go}>{t("Read with the model")}</Go></div></section>);
}
function One({ id, p, k, of, head, onBack, onNext, onKept }) {
  const s = useAsync(() => api(`/decks/${id}/pages/${p.n}`), [p.n]), [text, setText] = useState(null), [lost, setLost] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(""), last = k + 1 === of, name = t("Page {n} of {total}", { n: k + 1, total: of }), about = problemLines(p.problem);
  useEffect(() => { if (s.data) setText(keepPlace(localStorage, id, p.n) ?? s.data.text ?? ""); }, [s.data]);
  const type = v => { setErr(""); setText(v); keepPlace(localStorage, id, p.n, v); };
  async function use() {
    setBusy(true); setErr("");
    try { await api(`/decks/${id}/check`, { method: "PUT", json: { page: p.n, text } }); dropPlace(localStorage); onKept(); if (!last) return onNext(); await api(`/decks/${id}/check`, { method: "POST", json: {} }); return toMaterials(); }
    catch (e) { setErr(e.message); } setBusy(false);
  }
  return (<div className="two pc"><figure className="box">{lost ? <p>{t("The picture of this page could not be shown. You can still correct its text from your own copy.")}</p> : <img src={`/api/decks/${id}/pages/${p.n}/picture`} alt={t("{page}, as you handed it over", { page: name })} onError={() => setLost(true)} />}</figure>
    <section className="box"><h2 className="ser" ref={head} tabIndex={-1}>{name}</h2>
      {about && <p className="note"><strong>{about[0]}</strong> {about[1]}</p>}
      {s.error ? <Fail m={s.error} retry={s.retry} /> : text === null ? <Load>{t("Loading…")}</Load> : <><label className="fd" htmlFor="read">{t("The text of this page")}</label><textarea id="read" className="in" value={text} maxLength={20000} onChange={e => type(e.target.value)} />
        <p className="help">{text.includes("$") ? t("Formulas stand between dollar signs.") : ""} {last ? t("This is the last page. The cards are written next.") : t("The page is kept when you go on, so you can leave and return.")}</p></>}
      {err && <Fail m={err} />}
      <div className="row"><Go tone="big" busy={busy} disabled={text === null} onClick={use}>{t("Use this text")}</Go>{k > 0 && <button type="button" className="lk" disabled={busy} onClick={onBack}>{t("Previous page")}</button>}<a className="lk" href="#app/materials">{t("Leave and return later")}</a></div></section></div>);
}
