import { refileAll } from "../lib/refile.js";
import { useEffect, useState } from "react"; import { useGround } from "../lib/hooks.js";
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
import { methodsOf } from "../lib/methods.js"; import { Chip, Screen, Switch } from "../ui/screen.jsx";

/* ---------- Settings and Help ---------- */
function Settings({ onGone }) {
  const u = session.user(), [lang, setLang] = useState(u?.language || LANGS[0]), [exam, setExam] = useState(u?.exam || EXAMS[1]), [date, setDate] = useState(String(u?.examDate || "").slice(0, 10)), [msg, setMsg] = useState(""), [err, setErr] = useState(""), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [pw, setPw] = useState(""), [pwErr, setPwErr] = useState("");
  useGround("paper"); const [p, setP] = useState(u?.preferences || {}), [at, setAt] = useState(p.reminderTime || "18:00");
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
  const group = (cur, opts, on, label) => <div className="ops" role="group" aria-label={label}>{opts.map(([v, l], i) => <button type="button" key={l} className="op" aria-pressed={cur === v} onClick={e => on(v, e)}><b className="l">{String.fromCharCode(65 + i)}</b><span className="t">{l}</span></button>)}</div>;
  const prefer = json => { setErr(""); setMsg(""); return api("/me/preferences", { method: "PATCH", json }).then(d => { session.set({ ...session.user(), preferences: d.preferences }); setP(d.preferences); setMsg(t("Saved.")); }, e => setErr(e.message)); };
  return (<><Screen ground="soft" title={t("Settings")} chips={<Chip tone="paper">{t("Changes are saved as you make them, except the exam, which has its own button.")}</Chip>}>
    <div className="set-say"><div role="status" className="small">{msg}</div>{err && <Fail m={err} />}</div>
    <div className="set"><section className="stack" style={{ "--g": "30px" }}>
      <p className="set-why"><b>{t("Why the stop time matters.")}</b> {t("No new tasks are shown between your stop time and the start of the study day, so you sleep.")}</p>
      <div><h2 className="lab acc">{t("Daily goal")}</h2>{group(p.dailyGoalMinutes ?? 55, [30, 55, 90].map(n => [n, t("{n} minutes", { n })]), v => prefer({ dailyGoalMinutes: v }), t("Daily goal"))}</div>
      <div><h2 className="lab acc">{t("Rest day")}</h2>{group(p.restDay ?? "none", [["none", t("None")], ["sunday", t("Sunday")], ["saturday", t("Saturday")]], v => prefer({ restDay: v }), t("Rest day"))}<p className="small" style={{ marginTop: 10 }}>{t("A rest day is never counted as a missed day. It does not change your plan.")}</p></div>
      <div><h2 className="lab acc">{t("Reminder")}</h2><div className="set-row"><div><b>{t("Remind me once a day")}</b><p className="small">{t("Your choice is saved. Reminders are not sent yet.")}</p></div><Switch on={p.reminderEnabled} label={t("Remind me once a day")} onChange={v => prefer({ reminderEnabled: v })} /></div>
        <div className="field" style={{ marginTop: 16 }}><label className="fd" htmlFor="rt">{t("Reminder time")}</label><input id="rt" className="in" type="time" value={at} onChange={e => setAt(e.target.value)} onBlur={() => { if (at && at !== (p.reminderTime ?? "18:00")) prefer({ reminderTime: at }); }} /></div></div>
      {methodsOf({ preferences: p }).focusTimer && <div><h2 className="lab acc">{t("Focus timer")}</h2>{group(p.focusTimerMinutes ?? 0, [[25, t("25 minutes, then 5 off")], [50, t("50 minutes, then 10 off")], [0, t("Off")]], v => prefer({ focusTimerMinutes: v }), t("Focus timer"))}<p className="small" style={{ marginTop: 10 }}>{t("Your choice is saved. The timer itself is not in the app yet.")}</p></div>}
      <p><a className="lk" href="#app/methods">{t("Choose your study methods")}</a></p>
      <div><h2 className="lab acc">{t("Study plan")}</h2><PlanSetup /></div>
    </section><section className="stack" style={{ "--g": "30px" }}>
      <div><h2 className="lab acc">{t("Explanations in")}</h2>{group(lang, LANGS.map(l => [l, t(l)]), v => { setLang(v); loadLanguage(v).then(() => patch({ language: v }, () => t("Saved.")).then(ok => ok && dispatchEvent(new Event("ff-language")))); }, t("Language"))}</div>
      <div><h2 className="lab acc">{t("Your exam")}</h2>{group(exam, EXAMS.map(l => [l, t(l)]), setExam, t("Exam"))}{exam === "NEET" && <p className="small" style={{ marginTop: 8 }}>{t("NEET marking is provisional: +4 correct, -1 incorrect, 0 unanswered, 180 questions. 2026 pattern; the 2027 bulletin has not been published.")}</p>}<div className="field" style={{ marginTop: 16 }}><label className="fd" htmlFor="ed">{t("Exam date")}</label><DatePicker id="ed" value={date} onChange={setDate} lang={lang} /></div>
        <div className="tk-wrap" style={{ marginTop: 16 }}><Ticket onClick={() => { if (!date) return setErr(t("Choose your exam date.")); if (date < todayStr()) return setErr(t("The exam date is in the past. Choose a date from today onwards.")); patch({ exam, examDate: date, timezone: tz() }, d => (d.planReset ? t("Exam saved. Your timetable has been rebuilt for the new date.") : t("Exam saved."))); }}>{t("Save exam")}</Ticket></div></div>
      <div><h2 className="lab acc">{t("Study day")}</h2><p className="small" style={{ marginBottom: 10 }}>{t("The study day starts at this hour. Before it, Today still shows the day before, and late at night it shows no new tasks.")}</p>
        {group(u?.rolloverHour ?? 4, [0, 2, 4, 6].map(h => [h, t("Starts {v1}:00", { v1: String(h).padStart(2, "0") })]), h => patch({ rolloverHour: h }, t("Saved.")), t("Start of the study day"))}
        <p className="small" style={{ margin: "14px 0 10px" }}>{t("After the stop time Today says to stop and sleep. On the evening before the exam, the calm review runs from 18:00 to this time.")}</p>
        {group(u?.stopHour ?? 21, [20, 21, 22, 23].map(h => [h, t("Stop {h}:00", { h: h })]), h => patch({ stopHour: h }, t("Saved.")), t("Stop time"))}</div>
      <div><h2 className="lab acc">{t("Evening colours")}</h2>{group(evening, [["auto", t("Automatic, after 9 pm")], ["on", t("Always on")], ["off", t("Off")]], (v, e) => pref("ff.evening", v, setEvening, e), t("Evening colours"))}</div>
      <div><h2 className="lab acc">{t("Text size")}</h2>{group(text, [["", t("Default")], ["large", t("Large")]], v => pref("ff.text", v, setText), t("Text size"))}</div>
      <div><h2 className="lab acc">{t("Motion")}</h2>{group(motion, [["", t("System setting")], ["reduce", t("Reduce motion")], ["on", t("Motion on")]], v => pref("ff.motion", v, setMotion), t("Motion"))}</div>
    </section><section className="stack set-end" style={{ "--g": "26px" }}>
      <div className="rule" style={{ paddingTop: 10, marginBottom: 18 }}><h2 className="lab acc">{t("Your data")}</h2><p className="small" style={{ margin: "6px 0 12px" }}>{t("Download what is kept about you, as a JSON file.")}{" "}<a className="lk" href="#privacy">{t("Privacy notice (draft)")}</a></p>
        <a className="lk" href="/api/me/export" download="focusflow-data.json">{t("Download my data")}</a></div>
      <div className="rule acc" style={{ paddingTop: 10 }}><h2 className="lab acc">{t("Delete account")}</h2><p className="small" style={{ margin: "6px 0 12px" }}>{t("This permanently deletes your account, uploaded materials, cards and results.")}</p><div className="tk-wrap"><Ticket className="danger" onClick={() => setAsk(true)}>{t("Delete account")}</Ticket></div></div></section></div></Screen>
    <Dialog open={ask} title={t("Delete your account?")} confirm={t("Delete account")} cancel={t("Keep account")} danger busy={busy} onConfirm={erase} onCancel={() => { setAsk(false); setPw(""); setPwErr(""); }}><p>{t("Everything you have added and every result is removed and cannot be restored.")}</p>
      {u?.hasPassword ? <div className="field" style={{ marginTop: 14 }}><label className="fd" htmlFor="dp">{t("Your password")}</label><input id="dp" className="in" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); erase(); } }} aria-invalid={!!pwErr} aria-describedby={pwErr ? "dpe" : undefined} />{pwErr && <p id="dpe" role="alert" className="small" style={{ marginTop: 6 }}>{pwErr}</p>}</div>
        : <p className="small" style={{ marginTop: 10 }}>{t("Your account uses Google sign-in. For your security, you must have signed in within the last ten minutes.")}</p>}</Dialog></>);
}

export default Settings;
