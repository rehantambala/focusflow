import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, session } from "../lib/api.js"; import { t, tn } from "../lib/i18n.js"; import { addDays, todayStr } from "../lib/dates.js"; import { usePageHead } from "../lib/hooks.js"; import { STEPS } from "./story.js"; import { PROBLEM } from "./problem.js"; import { HOSTS } from "../lib/owner.js";
import DatePicker from "../ui/DatePicker.jsx"; import Select from "../ui/Select.jsx"; import { useExams } from "../lib/examrules.js"; import { coachLine, useOpenExams } from "../lib/openexams.js"; import Consent from "../ui/Consent.jsx"; import { keepButtonDrawn } from "../lib/gsi.js"; import Art from "../ui/Art.jsx"; import Board from "../ui/Board.jsx"; import Foot from "../ui/Foot.jsx"; import { RUN, Scratch, Ticket, useTier } from "../ui/ui.jsx"; import { landing, motionTier } from "../theme/fx.js"; import { Fail } from "../ui/parts.jsx";

export const LANGS = ["English", "Hindi", "Telugu"];
export const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } };

// ---- All words and controls are here; landing-motion.js, when motion is allowed, only sets the page moving (data-live). Without it the same markup is an ordinary page. ----
const Run = ({ className }) => <svg className={className} viewBox="0 0 1400 840" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d={RUN} /></svg>;
// The stroke behind each line of the second sentence: its last word stands on a line of its own, in every language.
const Marked = ({ text }) => { const words = text.split(" "), end = words.pop(); return <>{words.length > 0 && <><span className="hl">{words.join(" ")}</span>{" "}</>}<span className="hl">{end}</span></>; };

// The days to a date of the visitor's choice, and what each part of them is for. It starts at 120 days; nothing is saved.
const PHASES = n => [n > 30 && [t("Until 30 days"), t("Learn something new each morning. Recall it each evening.")], n > 7 && [n > 30 ? t("30 to 8 days") : t("Until 8 days"), t("Weakest topics first, then topics mixed.")],
  n > 1 && [n > 7 ? t("The last week") : t("Until the day before"), t("A paper each morning. Nothing new.")], [t("The day before"), t("Only the mistake book.")]].filter(Boolean);
function When() {
  const today = todayStr(), [date, setDate] = useState(() => addDays(today, 120)), n = date ? Math.round((Date.parse(date) - Date.parse(today)) / 864e5) : null;
  return (<section className="when"><div className="big-n cap" aria-hidden="true">{n ?? "–"}</div><div><h2 className="ser">{t("Days to your exam. When is it?")}</h2>
    <div className="field"><label className="fd" htmlFor="dd">{t("Exam date")}</label><DatePicker id="dd" value={date} min={addDays(today, 1)} onChange={setDate} /></div>
    <p className="sr" role="status">{n == null ? "" : tn(n, "{n} day to your exam", "{n} days to your exam")}</p>
    {n != null && <ul className="ph">{PHASES(n).map(([when, what]) => <li key={when}><b>{when}</b><span>{what}</span></li>)}</ul>}</div></section>);
}

// ---- One example question. Nothing is recorded and nothing is sent. ----
const OPTIONS = ["Zero", "9.8 m/s² downward", "9.8 m/s² upward", "Its maximum value"], RIGHT = 1, SURE = ["Guessing", "Fairly sure", "Certain"];
const SAID = [["You were guessing, and the answer was B.", "You were guessing, and you were right."], ["You were fairly sure, and the answer was B.", "You were fairly sure, and you were right."], ["You were certain, and the answer was B.", "You were certain, and you were right."]];
// The arrow keys move between the choices without choosing, because the second choice shows the result at once. Space or Enter chooses.
function Choices({ id, list, at, set, off, big, tag }) {
  const move = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...e.currentTarget.children]; if (!d) return;
    e.preventDefault(); all[(all.indexOf(document.activeElement) + d + all.length) % all.length].focus(); };
  return (<div role="radiogroup" aria-labelledby={id} className={big ? "ops" : "sures"} onKeyDown={move}>{list.map((x, i) => (
    <button type="button" role="radio" className={big ? `op ${tag?.(i)?.[0] || ""}`.trim() : "sure"} key={x} aria-checked={at === i} tabIndex={i === Math.max(at, 0) ? 0 : -1} disabled={off} onClick={() => set(i)}>
      {big && <span className="l" aria-hidden="true">{"abcd"[i]}</span>}<span className="t">{t(x)}</span>{tag?.(i) && <b className="tg">{tag(i)[1]}</b>}</button>))}</div>);
}
function Question({ dlg, onAccount }) {
  const said = useRef(), [a, setA] = useState(-1), [s, setS] = useState(-1), [shown, setShown] = useState(false), done = a >= 0 && s >= 0, right = a === RIGHT;
  useEffect(() => { if (!done) return; const id = setTimeout(() => setShown(true), motionTier() === "reduced" ? 0 : 380); return () => clearTimeout(id); }, [done]);
  useEffect(() => { if (shown) said.current.focus({ preventScroll: true }); else if (dlg.current.open) dlg.current.querySelector("[role=radio]").focus(); }, [shown]);
  const reset = () => { setA(-1); setS(-1); setShown(false); }, tag = i => (!shown ? null : i === RIGHT ? ["right", t("Correct")] : i === a ? ["wrong", t("Your answer")] : null);
  const trap = e => { if (e.key !== "Tab") return; const all = [...dlg.current.querySelectorAll("button:not([disabled],[tabindex='-1'])")], [from, to] = e.shiftKey ? [all[0], all.at(-1)] : [all.at(-1), all[0]];
    if (document.activeElement === from) { e.preventDefault(); to.focus(); } };
  return (<dialog ref={dlg} className="tq" role="dialog" aria-modal="true" aria-labelledby="tq-l" onClose={reset} onKeyDown={trap}>
    <header className="nbar"><button type="button" className="tk" onClick={() => dlg.current.close()}>{t("Close")}</button><span className="brand">FocusFlow</span></header>
    <div className="q"><div><p className="ser"><span id="tq-l">{t("Example question")}</span>{" · "}{t("Physics · Kinematics")}</p>
      <h2 id="tq-q" className="cap">{t("A ball is thrown straight up. At its highest point, what is its acceleration?")}</h2>
      <Choices id="tq-q" list={OPTIONS} at={a} set={i => done || setA(i)} big tag={tag} /></div>
      <aside className="sd">{!shown ? <><h3 className="ser" id="tq-c">{t("How sure are you?")}</h3><p>{t("Choose one answer, then say how sure you are. No account is needed.")}</p><Choices id="tq-c" list={SURE} at={s} set={i => done || setS(i)} off={a < 0} /></>
        : <><h3 className="ser" ref={said} tabIndex={-1} aria-describedby="vd-k vd-w">{right ? t("Correct.") : t("Not quite.")}</h3><p id="vd-k"><b>{t(SAID[s][+right])}</b></p>
          <p id="vd-w">{t("Why B is right. Gravity acts throughout the flight, so the acceleration stays 9.8 m/s² downward even when the speed is zero.")}</p>
          {a === 0 && <p>{t("A common mistake is to think that zero speed means zero acceleration.")}</p>}<p>{t("This is an example question. In FocusFlow, your questions come from your own notes.")}</p>
          <div className="row"><Ticket onClick={() => { dlg.current.close(); onAccount(); }}>{t("Do this with your own notes")}</Ticket><button type="button" className="lk" onClick={reset}>{t("Try again")}</button></div></>}</aside></div>
  </dialog>);
}

// Where the notes go and how to remove them, in the words of the Privacy page, with a link to each page.
const TRUST = ["Your notes are sent to Google’s Gemini, which writes the cards and questions.", "Your files are kept in {files}, and your other data in {database}.", "You can download your data, or delete your account, in Settings."];
const PAGES = [["#privacy", "Privacy"], ["#terms", "Terms"], ["#security", "Security"], ["#help", "Help"], ["#about", "About"]];
export default function Landing({ onDone, signIn }) {
  const [mode, setMode] = useState(signIn ? "login" : "register"), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [show, setShow] = useState(false), [f, setF] = useState({ email: "", password: "" }), [accept, setAccept] = useState(false), { rows } = useOpenExams(), said = useRef();
  said.current = mode === "register" && accept; // for the Google button, which is set up once
  const gid = import.meta.env.VITE_GOOGLE_CLIENT_ID, gref = useRef(), landRef = useRef(), dlg = useRef(), tier = useTier();
  // The opening plays only when the motion code was there before the first paint, so the headline is never shown and then taken away.
  // Everything is taken down when the page is left or motion is reduced.
  useLayoutEffect(() => { let stop, left = false; if (tier === "reduced") return; const go = (m, first) => { if (m && !left) stop = m.mount(landRef.current, first); };
    if (landing.now) go(landing.now, true); else landing.load().then(m => go(m)); return () => { left = true; stop?.(); }; }, [tier === "reduced"]);
  useEffect(() => { document.title = t("FocusFlow: a study coach for Indian exams"); }, []);
  async function finish(path, json) {
    setBusy(true); setErr("");
    try { const d = await api(path, { method: "POST", json }); session.set(d.user);
      // The browser's time zone is saved at sign-in, so "today" is the learner's own day. A failure here leaves the saved zone, or India.
      const zone = tz(); if (zone && zone !== d.user.timezone) api("/me", { method: "PATCH", json: { timezone: zone } }).then(x => session.set(x.user), () => {});
      onDone(); }
    catch (e) { if (e.code === "accept") setMode("register"); setErr(e.message); setBusy(false); } // a first sign-in with Google creates an account, so it needs the box as well
  }
  useEffect(() => { if (!gid) return; let stop; const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
    s.onload = () => { if (!gref.current) return; window.google.accounts.id.initialize({ client_id: gid, callback: r => finish("/auth/google", { credential: r.credential, accept: said.current }) });
      stop = keepButtonDrawn(gref.current, window.google.accounts.id); };
    document.head.appendChild(s); return () => { s.onload = null; stop?.(); s.remove(); }; }, []);
  const ask = () => { dlg.current.showModal(); dlg.current.querySelector("[role=radio]").focus(); }; // the first choice, not the Close button before it
  const reg = mode === "register", set = k => e => setF({ ...f, [k]: e.target.value });
  const to = m => { setMode(m); setErr(""); const el = document.getElementById("em"); el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true }); };
  // After a sign-in that ended, and from "Sign in" on a public page, the form is ready. Any other part named in the address is brought into view.
  useEffect(() => { if (signIn || location.hash === "#signin") to("login"); else if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start", behavior: "instant" }); }, []);
  return (<div ref={landRef} className="lp land"><a className="skip" href="#signin" onClick={e => { e.preventDefault(); to("login"); }}>{t("Skip to sign in")}</a>
    <header className="nbar"><button type="button" className="tk" aria-haspopup="dialog" onClick={ask}>{t("Try one")}</button><span className="brand">FocusFlow</span>
      <span className="nbar-r"><button type="button" className="tk out" onClick={() => to("login")}>{t("Sign in")}</button><button type="button" className="tk nbar-a" onClick={() => to("register")}>{t("Create account")}</button></span></header>
    <main><section className="run dk"><div className="pin"><div className="hero"><div className="hero-t"><h1 className="cap">{t("Answer first.")} <Marked text={t("Then learn why.")} /></h1>
        <p className="ser">{coachLine(rows)}</p>
        <div className="row"><Ticket className="big" aria-haspopup="dialog" onClick={ask}>{t("Try one question")}</Ticket><button type="button" className="lk" onClick={() => to("register")}>{t("Create an account")}</button></div></div>
        <div className="hero-f"><p className="cpt ser">{t("The Navier–Stokes equation. The marked term is why it is so hard.")}</p><Board fig /></div>
        <div className="scr" aria-hidden="true"><svg viewBox="0 0 26 120"><path pathLength="1" d="M13 6C2 26 24 44 13 62S4 98 13 114" /></svg><b>{t("Scroll")}</b></div></div>
      <div className="under" aria-hidden="true"><b className="cap">{t("Where study goes wrong")}</b></div><Run className="mk0" />
      <div className="trav" aria-hidden="true" data-n="many"><b className="big-n cap">120</b><span className="ser">{t("days to your exam")}</span><span className="ser">{t("day to your exam")}</span><span className="ser">{t("Today is the day")}</span><small>{t("Example")}</small></div></div></section>
      <section className="prob" aria-labelledby="prob-h"><h2 className="cap" id="prob-h">{t("Where study goes wrong")}</h2><ul>{PROBLEM.map(([head, why, does, to, see]) => <li key={to}><div><h3 className="ser">{t(head)}</h3><p>{t(why)}</p></div>
        <div className="box"><h4>{t("What FocusFlow does")}</h4><p>{t(does)}</p><a className="lk" href={to}>{t(see)}</a></div></li>)}</ul></section>
      <section className="deck" id="how"><h2 className="cap">{t("From a lecture page to a daily plan")}</h2><ol className="stp">{STEPS.map(([k, head, text], i) => <li key={k} id={`step-${k}`} style={{ "--i": i }}><div><b className="cap" aria-hidden="true">{i + 1}</b><h3 className="ser">{t(head)}</h3><p>{t(text)}</p></div><Art k={k} />{i < STEPS.length - 1 && <Scratch />}</li>)}</ol></section>
      <When />
      <section className="trust" aria-labelledby="trust-h"><h2 className="ser" id="trust-h">{t("Where your notes go")}</h2><ul className="kp">{TRUST.map(x => <li key={x}>{t(x, { files: HOSTS.files.company, database: HOSTS.database.company })}</li>)}</ul>
        <nav className="row" aria-labelledby="trust-h">{PAGES.map(([to, words]) => <a className="lk" key={to} href={to}>{t(words)}</a>)}</nav></section>
      <section className="gate dk" id="signin" aria-labelledby="mode"><div className="gate-t"><h2 className="cap" id="mode">{reg ? t("Begin") : t("Welcome back")}</h2>
        <p className="ser">{reg ? t("Add your own notes and your exam date. FocusFlow plans each day from there.") : t("Your plan, your cards and your mistake book are where you left them.")}</p>
      <form className="signin box" onSubmit={e => { e.preventDefault(); finish("/auth/" + mode, { email: f.email.trim(), password: f.password, ...(reg && { accept }) }); }}>
        <h3 className="ser">{reg ? t("Create an account") : t("Sign in")}</h3>
        <label htmlFor="em" className="fd">{t("Email address")}</label>
        <input id="em" className="in" type="email" value={f.email} onChange={set("email")} placeholder={t("name@example.com")} required autoComplete="email" />
        <label htmlFor="pw" className="fd" style={{ marginTop: 6 }}>{t("Password")}{reg ? t(" (at least eight characters)") : ""}</label>
        <div className="pw"><input id="pw" className="in" type={show ? "text" : "password"} value={f.password} onChange={set("password")} placeholder={t("Your password")} required minLength={reg ? 8 : undefined} maxLength={reg ? 72 : undefined} autoComplete={reg ? "new-password" : "current-password"} />
          <button type="button" className="lk" aria-pressed={show} onClick={() => setShow(!show)}>{show ? t("Hide password") : t("Show password")}</button></div>
        {reg && <Consent on={accept} set={setAccept} />}
        {err && <Fail m={err} />}
        <Ticket type="submit" className="big" busy={busy}>{busy ? (reg ? t("Creating account…") : t("Signing in…")) : reg ? t("Create account") : t("Sign in")}</Ticket>
        {gid && <><div className="small" style={{ margin: "8px 0" }}>{t("or")}</div><div ref={gref} style={{ minWidth: 0, width: "100%" }} /></>}
        <button type="button" className="lk" onClick={() => { setMode(reg ? "login" : "register"); setErr(""); }}>{reg ? t("Already have an account? Sign in") : t("Create account")}</button>
      </form></div>
        <div className="gate-f"><Board fig /></div></section></main>
    <Foot how="#how" />
    <div className="intro dk" aria-hidden="true"><Run /><b className="brand">FocusFlow</b></div>
    <Question dlg={dlg} onAccount={() => to("register")} /></div>);
}

// Step 2 of 2: the exam, its date and the language of explanations. The timetable is worked backwards from the date.
export function Setup({ onDone }) {
  const [f, setF] = useState({ exam: "", examDate: "", language: t("English") }), [when, setWhen] = useState(localStorage.getItem("ff.when") || ""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), exams = useExams(), exam = f.exam || (exams.names.includes("GATE") ? "GATE" : exams.names[0]);
  useEffect(() => { document.title = t("Your exam · FocusFlow"); }, []);
  // "Save and add a file" saves the same form and opens Materials; the ordinary button skips that step. It comes first, so Enter uses it.
  async function save(e) {
    const next = e.nativeEvent.submitter?.value; e.preventDefault(); setErr("");
    if (!f.examDate) return setErr(t("Choose your exam date."));
    if (f.examDate < todayStr()) return setErr(t("The exam date is in the past. Choose a date from today onwards."));
    setBusy(true);
    try { const d = await api("/me", { method: "PATCH", json: { ...f, exam, timezone: tz() } }); session.set(d.user); try { localStorage.setItem("ff.when", when.trim().slice(0, 80)); } catch { /* optional */ } if (next) history.replaceState(null, "", next); onDone(); }
    catch (x) { setErr(x.message); setBusy(false); }
  }
  const pick = (k, id, list, more, value = f[k]) => <Select id={id} labelledby={`${id}-l`} value={value} options={list.map(o => [o, t(o), more?.(o)])} onChange={v => setF(x => ({ ...x, [k]: v }))} />;
  return (<div className="app" data-ground="paper"><header className="nbar"><button type="button" className="tk out" onClick={() => { session.end(); onDone(); }}>{t("Sign out")}</button><span className="brand">FocusFlow</span></header>
    <main className="page"><header className="pgh" data-size="small"><h1 className="cap" ref={usePageHead()} tabIndex={-1}>{t("When is your exam?")}</h1><p className="ser">{t("Step 2 of 2. The date decides the plan, and nothing else is needed today.")}</p></header>
      <div className="hb cols setup"><form className="box stack" onSubmit={save}>
        <div className="field"><label className="fd" id="ex-l" htmlFor="ex">{t("Exam")}</label>{exams.names.length ? pick("exam", "ex", exams.names, exams.line, exam) : exams.loading ? <p id="ex">{t("Loading…")}</p> : <Fail m={t("The exams could not be read.")} retry={exams.retry} />}</div>
        <div className="field"><label className="fd" htmlFor="d">{t("Exam date")}</label><DatePicker id="d" value={f.examDate} onChange={v => setF(x => ({ ...x, examDate: v }))} lang={f.language} required /></div>
        <div className="field"><label className="fd" id="la-l" htmlFor="la">{t("Explanations in")}</label>{pick("language", "la", LANGS)}</div>
        <div className="field"><label className="fd" htmlFor="when">{t("When do you usually study? (optional)")}</label><input id="when" className="in" value={when} onChange={e => setWhen(e.target.value)} placeholder={t("For example, weekdays after dinner")} maxLength={80} />
          <span className="help">{t("Kept on this device only. Today shows it back to you, because a planned time is easier to keep.")}</span></div>
        {err && <Fail m={err} />}
        <div className="row"><Ticket type="submit" className="big" busy={busy} disabled={!exam}>{busy ? t("Saving…") : t("Plan backwards from this date")}</Ticket>
          <button type="submit" className="lk" value="#app/materials" disabled={busy || !exam}>{t("Save and add a file")}</button></div></form>
      <div className="setup-a"><Art k="cal" /><p className="ser">{t("Each day is worked out backwards from the exam, and made again after every mock test.")}</p></div></div></main></div>);
}
