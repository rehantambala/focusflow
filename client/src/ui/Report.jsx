import { useState } from "react"; import { api } from "../lib/api.js"; import { t } from "../lib/i18n.js";
// A question that is wrong or unclear can be reported. Two reports leave it out of new tests.
export function ReportQuestion({ item }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState(""), [said, setSaid] = useState("");
  async function send(e) { e.preventDefault(); if (!reason.trim()) return;
    try { const out = await api("/report", { method: "POST", json: { deck: item.deck, i: item.i, reason } });
      setSaid(out.hidden ? t("Reported. This question will not appear in new tests.") : t("Reported. Thank you.")); setOpen(false); }
    catch (x) { setSaid(x.message); } }
  return (<div style={{ marginTop: 22 }}>{!open ? <button type="button" className="lk" onClick={() => { setOpen(true); setSaid(""); }}>{t("Report this question")}</button>
    : <form className="field" onSubmit={send}><label className="fd" htmlFor="why-wrong">{t("What is wrong with it?")}</label><input id="why-wrong" className="in" value={reason} maxLength={300} onChange={e => setReason(e.target.value)} autoFocus />
        <div className="row" style={{ gap: "0 24px" }}><button type="submit" className="lk" disabled={!reason.trim()}>{t("Send report")}</button><button type="button" className="lk" onClick={() => setOpen(false)}>{t("Cancel")}</button></div></form>}
    <p className="small" role="status">{said}</p></div>);
}
