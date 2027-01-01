// The question before an account is deleted, and the deletion itself: in Settings, and where an older account is asked to accept the Terms.
import { useState } from "react"; import { api, session } from "../lib/api.js"; import { t } from "../lib/i18n.js"; import { close as closeRooms } from "../lib/rooms.js"; import { Dialog } from "./parts.jsx";
export default function DeleteAccount({ open, onClose, onError }) {
  const u = session.user(), [busy, setBusy] = useState(false), [pw, setPw] = useState(""), [pwErr, setPwErr] = useState("");
  async function erase() {
    if (u?.hasPassword && !pw) return setPwErr(t("Enter your password to confirm."));
    setBusy(true); setPwErr("");
    try { await api("/me", { method: "DELETE", json: u?.hasPassword ? { password: pw } : {} }); closeRooms(); session.clear(); localStorage.clear(); location.hash = ""; location.reload(); }
    catch (e) { if (e.code === "password") { setPwErr(e.message); setPw(""); } else { onError(e.message); onClose(); setPw(""); } setBusy(false); }
  }
  return (<Dialog open={open} title={t("Delete your account?")} confirm={t("Delete account")} cancel={t("Keep account")} danger busy={busy} onConfirm={erase} onCancel={() => { onClose(); setPw(""); setPwErr(""); }}><p>{t("Everything you have added and every result is removed and cannot be restored.")}</p>
    {u?.hasPassword ? <div className="field" style={{ marginTop: 14 }}><label className="fd" htmlFor="dp">{t("Your password")}</label><input id="dp" className="in" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); erase(); } }} aria-invalid={!!pwErr} aria-describedby={pwErr ? "dpe" : undefined} />{pwErr && <p id="dpe" role="alert" className="small" style={{ marginTop: 6 }}>{pwErr}</p>}</div>
      : <p className="small" style={{ marginTop: 10 }}>{t("Your account uses Google sign-in. For your security, you must have signed in within the last ten minutes.")}</p>}</Dialog>);
}
