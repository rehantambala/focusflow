// Shown once to an account from before the box at sign-up. Nothing else opens until it is answered; the person can still take their data, delete the account or sign out.
import { useEffect, useState } from "react"; import { api, session } from "../lib/api.js"; import { t } from "../lib/i18n.js";
import { Fail } from "../ui/parts.jsx"; import { Ticket } from "../ui/ui.jsx"; import { Go, Screen } from "../ui/screen.jsx"; import Consent from "../ui/Consent.jsx"; import DeleteAccount from "../ui/DeleteAccount.jsx";
export default function Accept({ onDone }) {
  const [on, setOn] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [ask, setAsk] = useState(false);
  useEffect(() => { document.title = t("Before you go on · FocusFlow"); }, []);
  async function save(e) { e.preventDefault(); setBusy(true); setErr("");
    try { session.set((await api("/me/accept", { method: "POST", json: { accept: on } })).user); onDone(); } catch (x) { setErr(x.message); setBusy(false); } }
  return (<div className="app" data-ground="paper"><header className="nbar"><button type="button" className="tk out" onClick={() => { session.end(); onDone(); }}>{t("Sign out")}</button><span className="brand">FocusFlow</span></header>
    <main id="main" className="page" tabIndex={-1}><Screen title={t("Before you go on")} size="small" note={t("FocusFlow now has Terms. You are asked once.")}><div className="setg">
      <form className="box stack" onSubmit={save}><Consent on={on} set={setOn} />{err && <Fail m={err} />}<div className="row"><Ticket type="submit" className="big" busy={busy}>{busy ? t("Saving…") : t("Continue")}</Ticket></div></form>
      <section className="box"><h2 className="ser">{t("If you do not accept")}</h2><p>{t("You can download your data and delete your account here. Until you choose, everything stays as it is.")}</p>
        <div className="row"><Go tone="out" href="/api/me/export" download="focusflow-data.json">{t("Download my data")}</Go><button type="button" className="lk" onClick={() => setAsk(true)}>{t("Delete account")}</button></div></section></div></Screen></main>
    <DeleteAccount open={ask} onClose={() => setAsk(false)} onError={setErr} /></div>);
}
