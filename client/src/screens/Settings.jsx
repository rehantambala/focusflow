import { refileAll } from "../lib/refile.js";
import { useEffect, useState } from "react";
import { setPref } from "../theme/theme.js";
import { api, session } from "../lib/api.js";
import { loadLanguage, t } from "../lib/i18n.js";
import { Dialog, Fail } from "../ui/parts.jsx";
import { close as closeRooms } from "../lib/rooms.js";
import DatePicker from "../ui/DatePicker.jsx";
import PlanSetup from "../ui/PlanSetup.jsx";
import { EXAMS, LANGS, tz } from "../landing/Landing.jsx";
import { todayStr } from "../lib/dates.js";
import { methodsOf } from "../lib/methods.js"; import { Go, Screen, Switch } from "../ui/screen.jsx";

/* ---------- Settings ---------- */
// One line of a card: what it is, a word on it, and the control.
const Opt = ({ name, about, children }) => <div className="opt"><span>{name}{about && <small>{about}</small>}</span>{children}</div>;
// options: [value, words]. The value goes back as it was given, a number or a word.
const Pick = ({ name, about, value, options, onChange }) => <Opt name={name} about={about}><select aria-label={name} value={String(value)} onChange={e => onChange(options.find(([v]) => String(v) === e.target.value)[0], e)}>{options.map(([v, words]) => <option key={v} value={String(v)}>{words}</option>)}</select></Opt>;
function Settings({ onGone }) {
  const u = session.user(), [lang, setLang] = useState(u?.language || LANGS[0]), [exam, setExam] = useState(u?.exam || EXAMS[1]), [date, setDate] = useState(String(u?.examDate || "").slice(0, 10)), [msg, setMsg] = useState(""), [err, setErr] = useState(""), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [pw, setPw] = useState(""), [pwErr, setPwErr] = useState("");
  const [p, setP] = useState(u?.preferences || {}), [at, setAt] = useState(p.reminderTime || "18:00");
  useEffect(() => { api("/me").then(d => { const now = d?.user?.preferences; if (now) { session.set({ ...session.user(), preferences: now }); setP(now); setAt(now.reminderTime); } }, () => { /* the saved choices are shown */ }); }, []);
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
  const prefer = json => { setErr(""); setMsg(""); return api("/me/preferences", { method: "PATCH", json }).then(d => { session.set({ ...session.user(), preferences: d.preferences }); setP(d.preferences); setMsg(t("Saved.")); }, e => setErr(e.message)); };
  const two = n => String(n).padStart(2, "0"), save = () => { if (!date) return setErr(t("Choose your exam date.")); if (date < todayStr()) return setErr(t("The exam date is in the past. Choose a date from today onwards.")); patch({ exam, examDate: date, timezone: tz() }, d => (d.planReset ? t("Exam saved. Your timetable has been rebuilt for the new date.") : t("Exam saved."))); };
  return (<><Screen title={t("Settings")} note={t("Each change is saved as you make it.")}>
    <div className="set-say"><p role="status">{msg}</p>{err && <Fail m={err} />}</div>
    <div className="setg"><section className="box"><h2 className="ser">{t("Your exam")}</h2><Pick name={t("Exam")} value={exam} options={EXAMS.map(l => [l, t(l)])} onChange={setExam} />{exam === "NEET" && <p className="small">{t("NEET marking is provisional: +4 correct, -1 incorrect, 0 unanswered, 180 questions. 2026 pattern; the 2027 bulletin has not been published.")}</p>}
        <div className="opt opt-d"><label htmlFor="ed">{t("Exam date")}<small>{t("The exam and its date are saved together, with the button.")}</small></label><DatePicker id="ed" value={date} onChange={setDate} lang={lang} /></div><div className="row"><Go onClick={save}>{t("Save exam")}</Go></div>
        <Pick name={t("Explanations in")} value={lang} options={LANGS.map(l => [l, t(l)])} onChange={v => { setLang(v); loadLanguage(v).then(() => patch({ language: v }, () => t("Saved.")).then(ok => ok && dispatchEvent(new Event("ff-language")))); }} /></section>
      <section className="box"><h2 className="ser">{t("Your day")}</h2><Pick name={t("Daily goal")} value={p.dailyGoalMinutes ?? 55} options={[30, 55, 90].map(n => [n, t("{n} minutes", { n })])} onChange={v => prefer({ dailyGoalMinutes: v })} />
        <Pick name={t("Rest day")} about={t("It is never counted as missed, and it does not change your plan.")} value={p.restDay ?? "none"} options={[["none", t("None")], ["sunday", t("Sunday")], ["saturday", t("Saturday")]]} onChange={v => prefer({ restDay: v })} />
        <Pick name={t("Stop time")} about={t("Nothing new is shown after this, so that you sleep.")} value={u?.stopHour ?? 21} options={[20, 21, 22, 23].map(h => [h, `${h}:00`])} onChange={h => patch({ stopHour: h }, t("Saved."))} />
        <Pick name={t("Start of the study day")} about={t("Before this hour, Today still shows the day before.")} value={u?.rolloverHour ?? 4} options={[0, 2, 4, 6].map(h => [h, `${two(h)}:00`])} onChange={h => patch({ rolloverHour: h }, t("Saved."))} />
        <Opt name={t("Remind me once a day")} about={t("Your choice is saved. Reminders are not sent yet.")}><Switch on={p.reminderEnabled} label={t("Remind me once a day")} onChange={v => prefer({ reminderEnabled: v })} /></Opt>
        <div className="opt"><label htmlFor="rt">{t("Reminder time")}</label><input id="rt" className="in" type="time" value={at} onChange={e => setAt(e.target.value)} onBlur={() => { if (at && at !== (p.reminderTime ?? "18:00")) prefer({ reminderTime: at }); }} /></div></section>
      <section className="box"><h2 className="ser">{t("How you study")}</h2><Opt name={t("How it chooses")} about={t("From the hour and the days that remain.")}><Go tone="out" href="#app/methods">{t("See the rules")}</Go></Opt>
        {methodsOf({ preferences: p }).focusTimer && <Pick name={t("Focus timer")} about={t("Your choice is saved. The timer itself is not in the app yet.")} value={p.focusTimerMinutes ?? 0} options={[[25, t("25 minutes, then 5 off")], [50, t("50 minutes, then 10 off")], [0, t("Off")]]} onChange={v => prefer({ focusTimerMinutes: v })} />}</section>
      <section className="box"><h2 className="ser">{t("Display")}</h2><Pick name={t("Evening colours")} value={evening} options={[["auto", t("Automatic, after 9 pm")], ["on", t("Always on")], ["off", t("Off")]]} onChange={(v, e) => pref("ff.evening", v, setEvening, e)} />
        <Pick name={t("Text size")} value={text} options={[["", t("Default")], ["large", t("Large")]]} onChange={v => pref("ff.text", v, setText)} /><Pick name={t("Motion")} value={motion} options={[["", t("System setting")], ["reduce", t("Reduce motion")], ["on", t("Motion on")]]} onChange={v => pref("ff.motion", v, setMotion)} /></section>
      <section className="box set-end"><h2 className="ser">{t("Study plan")}</h2><PlanSetup /></section>
      <section className="box set-end"><h2 className="ser">{t("Your data")}</h2><p>{t("Download what is kept about you, or delete your account and everything made from your notes.")}</p><div className="row"><Go href="/api/me/export" download="focusflow-data.json">{t("Download my data")}</Go><a className="lk" href="#privacy">{t("Privacy notice (draft)")}</a><button type="button" className="lk" onClick={() => setAsk(true)}>{t("Delete account")}</button></div></section></div></Screen>
    <Dialog open={ask} title={t("Delete your account?")} confirm={t("Delete account")} cancel={t("Keep account")} danger busy={busy} onConfirm={erase} onCancel={() => { setAsk(false); setPw(""); setPwErr(""); }}><p>{t("Everything you have added and every result is removed and cannot be restored.")}</p>
      {u?.hasPassword ? <div className="field" style={{ marginTop: 14 }}><label className="fd" htmlFor="dp">{t("Your password")}</label><input id="dp" className="in" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); erase(); } }} aria-invalid={!!pwErr} aria-describedby={pwErr ? "dpe" : undefined} />{pwErr && <p id="dpe" role="alert" className="small" style={{ marginTop: 6 }}>{pwErr}</p>}</div>
        : <p className="small" style={{ marginTop: 10 }}>{t("Your account uses Google sign-in. For your security, you must have signed in within the last ten minutes.")}</p>}</Dialog></>);
}

export default Settings;
