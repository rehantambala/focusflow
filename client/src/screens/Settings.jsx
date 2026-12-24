import { refileAll } from "../lib/refile.js";
import { useEffect, useState } from "react";
import { setPref } from "../theme/theme.js";
import { api, session } from "../lib/api.js";
import { loadLanguage, t } from "../lib/i18n.js";
import { Dialog, Fail } from "../ui/parts.jsx";
import { close as closeRooms } from "../lib/rooms.js";
import DatePicker from "../ui/DatePicker.jsx";
import PlanSetup from "../ui/PlanSetup.jsx";
import { Ticket } from "../ui/ui.jsx";
import { EXAMS, LANGS, tz } from "../landing/Landing.jsx";
import { todayStr } from "../lib/dates.js";
import { Title } from "../ui/shellkit.jsx";

/* ---------- Settings and Help ---------- */
function Settings({ onGone }) {
  const u = session.user(), [lang, setLang] = useState(u?.language || LANGS[0]), [exam, setExam] = useState(u?.exam || EXAMS[1]), [date, setDate] = useState(String(u?.examDate || "").slice(0, 10)), [msg, setMsg] = useState(""), [err, setErr] = useState(""), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [pw, setPw] = useState(""), [pwErr, setPwErr] = useState("");
  const [text, setText] = useState(localStorage.getItem("ff.text") || ""), [motion, setMotion] = useState(localStorage.getItem("ff.motion") || ""), [evening, setEvening] = useState(localStorage.getItem("ff.evening") || "auto");
  const pref = (k, v, set, e) => { set(v); if (k === "ff.text" || k === "ff.motion") document.documentElement.dataset[k.slice(3)] = v; setPref(k, v, e); };
  useEffect(() => { const f = () => setEvening(localStorage.getItem("ff.evening") || "auto"); addEventListener("ff-prefs", f); return () => removeEventListener("ff-prefs", f); }, []); // the header's toggle changes it too
  async function patch(json, ok) { setErr(""); setMsg(""); try { const d = await api("/me", { method: "PATCH", json }); session.set(d.user); if (d.refile) refileAll(); setMsg(typeof ok === "function" ? ok(d) : ok); return true; } catch (e) { setErr(e.message); return false; } }
  async function erase() {
    if (u?.hasPassword && !pw) return setPwErr(t("Enter your password to confirm."));
    setBusy(true); setPwErr("");
    try { await api("/me", { method: "DELETE", json: u?.hasPassword ? { password: pw } : {} }); closeRooms(); session.clear(); localStorage.clear(); location.hash = ""; location.reload(); }
    catch (e) { if (e.code === "password") { setPwErr(e.message); setPw(""); } else { setErr(e.message); setAsk(false); setPw(""); } setBusy(false); }
  }
  const group = (cur, opts, on, label) => <div className="ops" role="group" aria-label={label}>{opts.map(([v, l], i) => <button type="button" key={l} className="op" aria-pressed={cur === v} onClick={e => on(v, e)}><b className="l">{String.fromCharCode(65 + i)}</b><span className="t">{l}</span></button>)}</div>;
  return (<><div className="cols" style={{ "--a": "5fr", "--b": "6fr", "--gap": "80px" }}><section><Title m={44} x={76}>{t("Settings")}</Title><p className="sub" style={{ marginTop: 16, maxWidth: 420 }}>{t("Changes are saved as you make them, except the exam, which has its own button.")}</p>
    <div role="status" className="small" style={{ marginTop: 12, minHeight: 24 }}>{msg}</div>{err && <Fail m={err} />}</section>
    <section className="stack" style={{ "--g": "26px", paddingTop: 8 }}>
      <div><h2 className="lab acc">{t("Explanations in")}</h2>{group(lang, LANGS.map(l => [l, t(l)]), v => { setLang(v); loadLanguage(v).then(() => patch({ language: v }, () => t("Saved.")).then(ok => ok && dispatchEvent(new Event("ff-language")))); }, t("Language"))}</div>
      <div><h2 className="lab acc">{t("Your exam")}</h2>{group(exam, EXAMS.map(l => [l, t(l)]), setExam, t("Exam"))}{exam === "NEET" && <p className="small" style={{ marginTop: 8 }}>{t("NEET marking is provisional: +4 correct, -1 incorrect, 0 unanswered, 180 questions. 2026 pattern; the 2027 bulletin has not been published.")}</p>}<div className="field" style={{ marginTop: 16 }}><label className="fd" htmlFor="ed">{t("Exam date")}</label><DatePicker id="ed" value={date} onChange={setDate} lang={lang} /></div>
        <div className="tk-wrap" style={{ marginTop: 16 }}><Ticket onClick={() => { if (!date) return setErr(t("Choose your exam date.")); if (date < todayStr()) return setErr(t("The exam date is in the past. Choose a date from today onwards.")); patch({ exam, examDate: date, timezone: tz() }, d => (d.planReset ? t("Exam saved. Your timetable has been rebuilt for the new date.") : t("Exam saved."))); }}>{t("Save exam")}</Ticket></div></div>
      <div><h2 className="lab acc">{t("Study plan")}</h2><PlanSetup /></div>
      <div><h2 className="lab acc">{t("Text size")}</h2>{group(text, [["", t("Default")], ["large", t("Large")]], v => pref("ff.text", v, setText), t("Text size"))}</div>
      <div><h2 className="lab acc">{t("Motion")}</h2>{group(motion, [["", t("System setting")], ["reduce", t("Reduce motion")], ["on", t("Motion on")]], v => pref("ff.motion", v, setMotion), t("Motion"))}</div>
      <div><h2 className="lab acc">{t("Evening colours")}</h2>{group(evening, [["auto", t("Automatic, after 9 pm")], ["on", t("Always on")], ["off", t("Off")]], (v, e) => pref("ff.evening", v, setEvening, e), t("Evening colours"))}</div>
      <div><h2 className="lab acc">{t("Study day")}</h2><p className="small" style={{ marginBottom: 10 }}>{t("The study day starts at this hour. Before it, Today still shows the day before, and late at night it shows no new tasks.")}</p>
        {group(u?.rolloverHour ?? 4, [0, 2, 4, 6].map(h => [h, t("Starts {v1}:00", { v1: String(h).padStart(2, "0") })]), h => patch({ rolloverHour: h }, t("Saved.")), t("Start of the study day"))}
        <p className="small" style={{ margin: "14px 0 10px" }}>{t("After the stop time Today says to stop and sleep. On the evening before the exam, the calm review runs from 18:00 to this time.")}</p>
        {group(u?.stopHour ?? 21, [20, 21, 22, 23].map(h => [h, t("Stop {h}:00", { h: h })]), h => patch({ stopHour: h }, t("Saved.")), t("Stop time"))}</div>
      <div className="rule" style={{ paddingTop: 10, marginBottom: 18 }}><h2 className="lab acc">{t("Your data")}</h2><p className="small" style={{ margin: "6px 0 12px" }}>{t("Download what is kept about you, as a JSON file.")}{" "}<a className="lk" href="#privacy">{t("Privacy notice (draft)")}</a></p>
        <a className="lk" href="/api/me/export" download="focusflow-data.json">{t("Download my data")}</a></div>
      <div className="rule acc" style={{ paddingTop: 10 }}><h2 className="lab acc">{t("Delete account")}</h2><p className="small" style={{ margin: "6px 0 12px" }}>{t("This permanently deletes your account, uploaded materials, cards and results.")}</p><div className="tk-wrap"><Ticket className="danger" onClick={() => setAsk(true)}>{t("Delete account")}</Ticket></div></div></section></div>
    <Dialog open={ask} title={t("Delete your account?")} confirm={t("Delete account")} cancel={t("Keep account")} danger busy={busy} onConfirm={erase} onCancel={() => { setAsk(false); setPw(""); setPwErr(""); }}><p>{t("Everything you have added and every result is removed and cannot be restored.")}</p>
      {u?.hasPassword ? <div className="field" style={{ marginTop: 14 }}><label className="fd" htmlFor="dp">{t("Your password")}</label><input id="dp" className="in" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); erase(); } }} aria-invalid={!!pwErr} aria-describedby={pwErr ? "dpe" : undefined} />{pwErr && <p id="dpe" role="alert" className="small" style={{ marginTop: 6 }}>{pwErr}</p>}</div>
        : <p className="small" style={{ marginTop: 10 }}>{t("Your account uses Google sign-in. For your security, you must have signed in within the last ten minutes.")}</p>}</Dialog></>);
}

export default Settings;
