import { useState } from "react"; import { api } from "../lib/api.js"; import { t } from "../lib/i18n.js"; import { Fail } from "./parts.jsx"; import { Chips, Go } from "./screen.jsx";
// The end of a finished day: the small step of the week, and the look back. Every answer is one of a short list; nothing is typed or scored.
const STEPS = [["cards", "Review cards on each study day"], ["mixed", "Answer mixed questions on each study day"], ["goal", "Reach the daily goal"], ["stop", "Stop by the stop time"]];
const WORKED = [["start", "Starting on time"], ["answer", "Answering before looking"], ["mistakes", "Reviewing mistakes first"], ["nothing", "Nothing yet"]], CHANGE = [["earlier", "Start earlier"], ["certain", "Fewer certain guesses"], ["review", "Review before new work"], ["break", "A break between topics"]];
const said = list => list.map(([id, words]) => [id, t(words)]);
export function SmallStep({ step, onSaved }) {
  const [open, setOpen] = useState(!step), [err, setErr] = useState(""), name = step && STEPS.find(([id]) => id === step.id)?.[1];
  const choose = async id => { setErr(""); try { await api("/me/step", { method: "POST", json: { step: id } }); setOpen(false); onSaved(); } catch (e) { setErr(e.message); } };
  return (<section className="kz"><div><h2 className="lab acc">{t("This week’s small step")}</h2>{name && <b>{t(name)}</b>}</div>
    {step && <><span>{t("Kept on {n} of {of} study days so far.", { n: step.kept, of: step.of })}</span><div className="kz-d" aria-hidden="true">{step.days.map((on, i) => <i key={i} data-on={on || undefined} />)}</div></>}
    {open ? <div className="kz-w"><p>{t("Choose one small change for this week. The app counts the days you keep it.")}</p><Chips label={t("This week’s small step")} options={said(STEPS)} value={step?.id} onChange={choose} /></div> : <button type="button" className="lk" onClick={() => setOpen(true)}>{t("Choose another step")}</button>}{err && <Fail m={err} />}</section>);
}
export function LookBack({ saved }) {
  const [worked, setWorked] = useState(saved?.worked || null), [change, setChange] = useState(saved?.change || null), [msg, setMsg] = useState(""), [err, setErr] = useState("");
  const pick = set => v => { set(v); setMsg(""); };
  const save = async () => { setErr(""); setMsg(""); if (!worked || !change) return setErr(t("Choose one answer to each question.")); try { await api("/me/look-back", { method: "POST", json: { worked, change } }); setMsg(t("Look back saved.")); } catch (e) { setErr(e.message); } };
  return (<section className="box"><h2 className="lab acc">{t("Look back in two minutes")}</h2><p>{t("Two short questions about today. Nothing here is scored.")}</p>
    <h3>{t("What worked today?")}</h3><Chips label={t("What worked today?")} options={said(WORKED)} value={worked} onChange={pick(setWorked)} />
    <h3>{t("One thing to change tomorrow")}</h3><Chips label={t("One thing to change tomorrow")} options={said(CHANGE)} value={change} onChange={pick(setChange)} />
    <div className="row"><Go tone="amber" onClick={save}>{t("Save look back")}</Go><span role="status">{msg}</span></div>{err && <Fail m={err} />}</section>);
}
