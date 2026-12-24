import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, session } from "../lib/api.js"; import { locale, t } from "../lib/i18n.js"; import Quote from "./Quote.jsx"; import { todayStr } from "../lib/dates.js";
import DatePicker from "../ui/DatePicker.jsx"; import ThemeToggle from "../ui/ThemeToggle.jsx"; import { keepButtonDrawn } from "../lib/gsi.js"; import Logo from "../ui/Logo.jsx"; import { Count, MotionToggle, Ticket, Flag, sz, useTier } from "../ui/ui.jsx"; import { landing, reveal, parallax } from "../theme/fx.js"; import Story from "./Story.jsx"; import { Fail } from "../ui/parts.jsx";

export const EXAMS = ["University semester", "GATE", "JEE", "NEET", "Other"], LANGS = ["English", "Hindi", "Telugu"];
export const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } };

// The drawn student is a fictional character. Each stroke is drawn in turn; the animation is removed by the motion setting.
const STROKES = [
  ["M10 270 H350", 0], ["M320 270 V190 L280 150", .1], ["M262 142 L300 122 L312 152 L276 166 Z", .2], ["M70 270 C70 205 100 170 150 165 C200 170 230 205 230 270", .3],
  ["M108 112 C108 72 140 58 170 66 C190 72 196 90 192 106", .55], ["M142 118 H158", .7], ["M138 138 Q150 146 164 138", .75], ["M100 215 L124 266", .8], ["M200 215 L186 266", .8],
  ["M96 268 L152 250 L208 268", .9], ["M96 268 V280 L152 262 L208 280 V268 M152 250 V262", 1],
];
function Sketch() {
  return (<svg className="sketch" viewBox="0 0 360 300" role="img" aria-label={t("Drawn illustration of a student with round glasses reading an open book at a desk under a lamp")} fill="none" stroke="#FBFAF4" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
    <path className="lamp-cone" d="M268 168 L236 268 H304 L294 158 Z" fill="#FEB914" fillOpacity=".45" stroke="none" />
    {STROKES.slice(0, 4).map(([d, s]) => <path key={d} className="draw" pathLength="1" d={d} style={{ animationDelay: s + "s" }} />)}
    <circle className="draw" pathLength="1" cx="150" cy="115" r="42" style={{ animationDelay: ".45s" }} />
    {STROKES.slice(4, 5).map(([d, s]) => <path key={d} className="draw" pathLength="1" d={d} style={{ animationDelay: s + "s" }} />)}
    <circle className="draw" pathLength="1" cx="132" cy="118" r="10" style={{ animationDelay: ".65s" }} /><circle className="draw" pathLength="1" cx="168" cy="118" r="10" style={{ animationDelay: ".65s" }} />
    {STROKES.slice(5).map(([d, s]) => <path key={d} className="draw" pathLength="1" d={d} style={{ animationDelay: s + "s" }} />)}
    {["M206 72 L224 58", "M214 98 L238 94", "M92 80 L78 68"].map((d, i) => <path key={d} className="draw" pathLength="1" stroke="#FEB914" d={d} style={{ animationDelay: 1.1 + i * .05 + "s" }} />)}
  </svg>);
}
const Rule = ({ n, head, children }) => (<li data-rv><span className="n" aria-hidden="true"><Count n={Number(n)} /></span><div><b>{head}</b><span style={{ fontSize: "1rem", lineHeight: 1.45 }}>{children}</span></div></li>);

export default function Landing({ onDone }) {
  const [mode, setMode] = useState("login"), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [show, setShow] = useState(false), [f, setF] = useState({ email: "", password: "" });
  const gid = import.meta.env.VITE_GOOGLE_CLIENT_ID, gref = useRef(), landRef = useRef(), tier = useTier();
  useEffect(() => parallax(landRef.current), [tier]);
  // The opening sequence plays only when the motion code was there before the first paint, so the hero is never shown and then covered.
  // Everything is taken down when the page is left or motion is reduced.
  useLayoutEffect(() => { let stop, left = false; if (tier === "reduced") return; const go = (m, first) => { if (m && !left) stop = m.mount(landRef.current, first); };
    if (landing.now) go(landing.now, true); else landing.load().then(m => go(m)); return () => { left = true; stop?.(); }; }, [tier === "reduced"]);
  useEffect(() => reveal(landRef.current, ".rules [data-rv]"), []);
  useEffect(() => { document.title = t("FocusFlow: a study coach for Indian exams"); }, []);
  async function finish(path, json) {
    setBusy(true); setErr("");
    try { const d = await api(path, { method: "POST", json }); session.set(d.user);
      // The browser's time zone is saved at sign-in, so "today" is the learner's own day. A failure here leaves the saved zone, or India.
      const zone = tz(); if (zone && zone !== d.user.timezone) api("/me", { method: "PATCH", json: { timezone: zone } }).then(x => session.set(x.user), () => {});
      onDone(); }
    catch (e) { setErr(e.message); setBusy(false); }
  }
  useEffect(() => { if (!gid) return; let stop; const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
    s.onload = () => { if (!gref.current) return; window.google.accounts.id.initialize({ client_id: gid, callback: r => finish("/auth/google", { credential: r.credential }) });
      stop = keepButtonDrawn(gref.current, window.google.accounts.id); };
    document.head.appendChild(s); return () => { s.onload = null; stop?.(); s.remove(); }; }, []);
  const reg = mode === "register", set = k => e => setF({ ...f, [k]: e.target.value });
  const to = m => { setMode(m); setErr(""); const el = document.getElementById("em"); el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true }); };
  // In English the lines widen as they land and the last word is marked. Hindi and Telugu stand still.
  const en = locale() === "en-GB", a = t("Answer first."), b = t("Then learn why."), at = b.lastIndexOf(" ") + 1;
  return (<div ref={landRef} className="lp"><main><a className="skip" href="#signin" onClick={e => { e.preventDefault(); document.getElementById("em")?.focus(); }}>{t("Skip to sign in")}</a>
    <section className="hero"><div className="row hero-top"><Logo size={44} /><div className="row"><a className="lk" href="#how">{t("How it works")}</a>
      <a className="lk" href="#signin" onClick={e => { e.preventDefault(); to("login"); }}>{t("Sign in")}</a><div className="tk-stub"><Ticket onClick={() => to("register")}>{t("Create account")}</Ticket></div></div></div>
      <div className="hero-in"><div><p className="lab">{t("A study coach for GATE, JEE, NEET and university exams")}</p>
        <h1 className={en ? "H en" : "H"}><span><span>{a}</span> <span>{en ? <>{b.slice(0, at)}<b>{b.slice(at)}</b></> : b}</span></span></h1>
        <div className="hero-r"><p className="sub">{t("FocusFlow reads your own notes, plans each day around your exam date and asks before it explains. Explanations come in English, Hindi or Telugu.")}</p>
          <div className="tk-wrap"><Ticket onClick={() => to("register")}>{t("Create account")}</Ticket></div></div></div>
        <div className="tkt hero-r" aria-hidden="true"><div><div className="lab">{t("Example")}</div><div className="lab">{t("Physics · Kinematics")}</div>
          <div className="H">{t("{certainty}, and correct", { certainty: t("Certain") })}</div><p>{t("Each answer carries a level of certainty.")}</p><div className="lab">{t("How sure are you?")}</div></div></div></div></section>
    <ul className="band H">{[a, t("Say how sure you are."), b].map(x => <li key={x}>{x.replace(/[.।]$/, "")}</li>)}</ul>
    <div className="land"><section className="land-m" id="signin" data-ground="cream" aria-labelledby="mode">
      <div className="row" style={{ justifyContent: "space-between" }}><ThemeToggle /><button type="button" className="lk" onClick={() => { setMode(reg ? "login" : "register"); setErr(""); }}>{reg ? t("Sign in") : t("Create account")}</button></div>
      <p><a className="lk" href="#ten-steps">{t("See the ten steps")}</a></p>
      <div id="how"><h2 className="lab">{t("How we work")}</h2>
        <ol className="rules"><Rule n="1" head={t("Answer first.")}>{t("You choose an answer and say how sure you are before any explanation appears.")}</Rule>
          <Rule n="2" head={t("One reason per task.")}>{t("Every task in your plan states why it is there.")}</Rule>
          <Rule n="3" head={t("No pile of overdue work.")}>{t("You see today’s session, not a count of what you missed.")}</Rule></ol></div>
      <form className="signin" onSubmit={e => { e.preventDefault(); finish("/auth/" + mode, { email: f.email.trim(), password: f.password }); }}>
        <h2 className="lab" id="mode">{reg ? t("Create account") : t("Sign in")}</h2>
        <label htmlFor="em" className="fd">{t("Email address")}</label>
        <input id="em" className="in" type="email" value={f.email} onChange={set("email")} placeholder={t("name@example.com")} required autoComplete="email" />
        <label htmlFor="pw" className="fd" style={{ marginTop: 6 }}>{t("Password")}{reg ? t(" (at least eight characters)") : ""}</label>
        <div className="pw"><input id="pw" className="in" type={show ? "text" : "password"} value={f.password} onChange={set("password")} placeholder={t("Your password")} required minLength={reg ? 8 : undefined} maxLength={reg ? 72 : undefined} autoComplete={reg ? "new-password" : "current-password"} />
          <button type="button" className="lk" aria-pressed={show} onClick={() => setShow(!show)}>{show ? t("Hide password") : t("Show password")}</button></div>
        {err && <Fail m={err} />}
        <Ticket type="submit" busy={busy} style={{ marginTop: 14 }}>{busy ? (reg ? t("Creating account…") : t("Signing in…")) : reg ? t("Create account") : t("Sign in")}</Ticket>
        {gid && <><div className="small" style={{ margin: "8px 0" }}>{t("or")}</div><div ref={gref} style={{ minWidth: 0, width: "100%" }} /></>}
      </form>
      <p className="small" style={{ maxWidth: 520 }}>{t("FocusFlow supports your study. It does not replace your teachers or your textbooks.")}{" "}<a className="lk" href="#privacy">{t("Privacy notice (draft)")}</a></p>
    </section>
    <section className="land-q" aria-label={t("Quote of the day")}>
      <div className="E qd">{t("Quote of the day")}</div>
      <Quote drawing={<Sketch />} />
    </section>
    <div className="scallop" aria-hidden="true" /></div></main>
    <Story />
    <footer className="foot"><a className="lk" href="#signin" onClick={e => { e.preventDefault(); document.getElementById("em")?.focus(); }}>{t("Return to sign in")}</a><a className="lk" href="#privacy">{t("Privacy notice (draft)")}</a><MotionToggle /></footer></div>);
}

// Step 2 of 2: the exam, its date and the language of explanations. The timetable is worked backwards from the date.
export function Setup({ onDone }) {
  const [f, setF] = useState({ exam: EXAMS[1], examDate: "", language: t("English") }), [when, setWhen] = useState(localStorage.getItem("ff.when") || ""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { document.title = t("Your exam · FocusFlow"); }, []);
  async function save(e) {
    e.preventDefault(); setErr("");
    if (!f.examDate) return setErr(t("Choose your exam date."));
    if (f.examDate < todayStr()) return setErr(t("The exam date is in the past. Choose a date from today onwards."));
    setBusy(true);
    try { const d = await api("/me", { method: "PATCH", json: { ...f, timezone: tz() } }); session.set(d.user); try { localStorage.setItem("ff.when", when.trim().slice(0, 80)); } catch { /* optional */ } onDone(); }
    catch (x) { setErr(x.message); setBusy(false); }
  }
  const pick = (k, list) => (<div className="ops">{list.map((o, i) => <button type="button" key={o} className="op" aria-pressed={f[k] === o} onClick={() => setF({ ...f, [k]: o })}><b className="l">{String.fromCharCode(65 + i)}</b><span className="t">{t(o)}</span></button>)}</div>);
  return (<div className="app" data-ground="cream"><header className="top"><Logo /><span style={{ marginLeft: "auto" }}><ThemeToggle /></span><button type="button" className="lk" onClick={() => { session.end(); onDone(); }}>{t("Sign out")}</button></header>
    <main className="page setup"><form className="cols" style={{ "--a": "5fr", "--b": "6fr", "--gap": "80px" }} onSubmit={save}>
      <section><Flag>{t("Step 2 of 2")}</Flag><h1 className="H h1" style={{ ...sz(52, 104), marginTop: 14 }}>{t("Your exam")}</h1>
        <p className="sub" style={{ marginTop: 18, maxWidth: 420 }}>{t("The date sets how the plan is worked backwards. The language sets how explanations are written. You can change either later in Settings.")}</p>
        <div className="field" style={{ marginTop: 26, maxWidth: 420 }}><label className="fd" htmlFor="when">{t("When do you usually study? (optional)")}</label><input id="when" className="in" value={when} onChange={e => setWhen(e.target.value)} placeholder={t("For example, weekdays after dinner")} maxLength={80} />
          <span className="help">{t("Kept on this device only. Today shows it back to you, because a planned time is easier to keep.")}</span></div></section>
      <section style={{ paddingTop: 8 }}>
        <h2 className="lab acc">{t("Your exam")}</h2>{pick("exam", EXAMS)}
        <div className="field" style={{ marginTop: 26 }}><label className="fd" htmlFor="d">{t("Exam date")}</label><DatePicker id="d" value={f.examDate} onChange={v => setF(x => ({ ...x, examDate: v }))} lang={f.language} required /></div>
        <h2 className="lab acc" style={{ marginTop: 26 }}>{t("Explanations in")}</h2>{pick("language", LANGS)}
        {err && <div style={{ marginTop: 16 }}><Fail m={err} /></div>}
        <div className="tk-wrap" style={{ marginTop: 26 }}><Ticket type="submit" busy={busy}>{busy ? t("Saving…") : t("Save and continue")}</Ticket></div></section>
    </form></main><div className="scallop" aria-hidden="true" /></div>);
}
