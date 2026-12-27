import { useRef, useState } from "react"; import { api } from "../lib/api.js"; import { t, tn } from "../lib/i18n.js"; import { useAsync } from "../lib/hooks.js";
import { LIMIT, askBody, askState, passageLine } from "../lib/ask.js"; import { Failed, Load } from "../ui/shellkit.jsx"; import { Box, Chip, Go, Screen } from "../ui/screen.jsx"; import Md from "../ui/Md.jsx"; import Source from "../ui/Source.jsx";

/* ---------- Ask your notes ---------- */
// The answer is the model's own words, so it goes through Md, which cleans it; quotations and passages are the learner's text and are shown as they are.
function Found({ d, title }) {
  return (<><div className="sub ask-a" id="ask-a"><Md>{d.answer}</Md></div>
    <h3>{t("Where this comes from")}</h3>
    <ol className="ask-c">{d.citations.map((c, i) => <li key={i}><q>{c.quote}</q><Source src={{ material: c.deckId, page: c.page, quote: c.quote, title: title(c.deckId) }} /><span className="small">{title(c.deckId)}</span></li>)}</ol>
    <details className="ask-p"><summary className="lk">{t("Show the passages used")}</summary><ol>{d.passages.map((p, i) => <li key={i}><strong>{passageLine(title(p.deckId), p.page)}</strong><p>{p.text}</p></li>)}</ol></details></>);
}
const Missing = ({ d }) => (<><p id="ask-a">{tn(d.searched.decks, "{n} upload was searched, in {p}.", "{n} uploads were searched, in {p}.", { p: tn(d.searched.passages, "{n} passage", "{n} passages") })}</p>
  <p>{t("Upload the chapter that covers it, then ask again.")}</p><div className="row"><Go href="#app/materials">{t("Add study material")}</Go></div></>);

export default function Ask() {
  const s = useAsync(() => api("/decks"), []), [question, setQuestion] = useState(""), [some, setSome] = useState([]), [r, setR] = useState({ state: "idle" }), head = useRef(), turn = useRef(0);
  if (s.loading) return <Load>{t("Loading topics…")}</Load>; if (s.error) return <Failed title={t("Ask your notes")} s={s} />;
  const ready = s.data.filter(d => d.status === "ready"), waiting = ready.filter(d => d.notesIndex?.state !== "ready").length, title = id => ready.find(d => d._id === id)?.title || t("A deleted upload"), busy = r.state === "loading";
  async function ask(e) {
    e?.preventDefault(); if (busy || !question.trim()) return; const mine = ++turn.current; setR({ state: "loading" }); let next;
    try { next = askState(await api("/ask", { method: "POST", json: askBody(question, some) })); } catch (x) { next = askState(null, x); }
    if (mine !== turn.current) return; setR(next); requestAnimationFrame(() => head.current?.focus()); // the answer is read out from its heading
  }
  const heading = { found: t("Answer from your notes"), none: t("Your notes do not answer this"), limit: t("No more questions for now"), error: t("The question was not answered") }[r.state];
  return (<Screen ground="soft" title={t("Ask your notes")} chips={ready.length > 0 && <Chip n={ready.length}>{tn(ready.length, "upload", "uploads")}</Chip>} note={t("Answers come only from your own uploads, with the words they rest on.")}>
    {!ready.length ? <Box title={t("No topics yet.")}><p>{t("Add study material first. Questions are answered only from what you have added.")}</p><div className="row"><Go href="#app/materials">{t("Add study material")}</Go></div></Box>
      : <><form className="box ask" onSubmit={ask}>
        <label className="lab acc" htmlFor="ask-q">{t("Your question")}</label>
        <textarea id="ask-q" className="in" rows={3} maxLength={LIMIT} value={question} aria-describedby="ask-n" onChange={e => setQuestion(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) ask(e); }} />
        <p id="ask-n" className="help cnt">{t("{n} of {max} characters", { n: question.length, max: LIMIT })}</p>
        {ready.length > 1 && <fieldset><legend className="fd">{t("Search only these uploads (optional)")}</legend>{ready.map(d => <label key={d._id} className="ask-d"><input type="checkbox" checked={some.includes(d._id)} onChange={e => setSome(e.target.checked ? [...some, d._id] : some.filter(x => x !== d._id))} /><span>{d.title}</span></label>)}</fieldset>}
        {waiting > 0 && <p className="note">{tn(waiting, "{n} upload is still being prepared for searching and may be left out.", "{n} uploads are still being prepared for searching and may be left out.")}</p>}
        <div className="row"><Go type="submit" busy={busy || undefined} disabled={busy || !question.trim()}>{t("Ask")}</Go></div>
        <p className="help">{t("Your question and the passages found are sent to the language model. The question is not stored.")}</p></form>
      <div role="status">{busy && <p className="box">{t("Searching your notes, then writing an answer only from what is found.")}</p>}</div>
      {heading && <section className="box ask-r" data-state={r.state} aria-labelledby="ask-h"><h2 id="ask-h" ref={head} tabIndex={-1} aria-describedby="ask-a" className="lab acc">{heading}</h2>
        {r.state === "found" ? <Found d={r.data} title={title} /> : r.state === "none" ? <Missing d={r.data} /> : <><p id="ask-a">{r.message}</p>{r.state === "error" && <div className="row"><button type="button" className="lk" onClick={ask}>{t("Try again")}</button></div>}</>}</section>}</>}
  </Screen>);
}
