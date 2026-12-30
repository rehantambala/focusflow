import { useEffect, useRef } from "react";
import { t } from "../lib/i18n.js"; 
import { Ticket } from "./ui.jsx";
export const Fail = ({ m, retry }) => (<div role="alert" className="note error"><strong>{t("Problem")}:</strong> {m}{retry && <> <button type="button" className="lk" onClick={retry}>{t("Try again")}</button></>}</div>);
export const Bar = ({ v, label, fill }) => (<div className="bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin="0" aria-valuemax="100"><i style={{ width: `${v}%`, ...fill }} /></div>);
export function Dialog({ open, title, children, confirm, cancel = t("Cancel"), danger, onConfirm, onCancel, busy }) {
  const ref = useRef();
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (<dialog ref={ref} aria-labelledby="dlg-title" onCancel={e => { e.preventDefault(); onCancel(); }}><h2 id="dlg-title" className="H">{title}</h2>{children}
    <div className="row"><button type="button" className="lk" onClick={onCancel}>{cancel}</button><Ticket className={danger ? "danger" : ""} disabled={busy} onClick={onConfirm}>{confirm}</Ticket></div></dialog>);
}
