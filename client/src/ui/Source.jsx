import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js"; import { sourceLine, videoMoment } from "../lib/session.js"; import { t } from "../lib/i18n.js"; import Md from "./Md.jsx";

// Where a card or question came from, with the page itself a tap away.
export default function Source({ src }) {
  const [page, setPage] = useState(null), ref = useRef();
  useEffect(() => { if (page && !ref.current.open) ref.current.showModal(); }, [page]);
  const line = sourceLine(src), moment = videoMoment(src);
  if (!line) return null;
  if (!src.page) return <p className="small" style={{ marginTop: 8 }}>{line}</p>;
  async function open() { try { setPage(await api(`/decks/${src.material}/pages/${src.page}`)); } catch (e) { setPage({ error: e.message }); } }
  return (<><p style={{ marginTop: 8 }}><button type="button" className="lk" onClick={open}>{line}</button></p>
    {moment && <p className="small"><a className="lk" href={moment.href} target="_blank" rel="noopener noreferrer">{t("Watch this part")}</a> {t("From {time}. YouTube opens in a new tab.", { time: moment.time })}</p>}
    {page && <dialog ref={ref} aria-label={line} onClose={() => setPage(null)} style={{ width: "min(680px,94vw)" }}>
      <h2 className="H">{line}</h2>
      {page.error ? <p>{page.error}</p> : <><p className="small">{t("The words quoted: “{quote}”", { quote: src.quote })}</p>
        <div style={{ maxHeight: "55vh", overflow: "auto", marginTop: 10, whiteSpace: "pre-wrap" }}><Md>{page.text}</Md></div></>}
      <div className="row"><button type="button" className="lk" onClick={() => ref.current.close()}>{t("Close")}</button></div></dialog>}</>);
}
