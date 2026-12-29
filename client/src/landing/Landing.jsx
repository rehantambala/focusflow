import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, session } from "../lib/api.js"; import { locale, t } from "../lib/i18n.js"; import { todayStr } from "../lib/dates.js";
import DatePicker from "../ui/DatePicker.jsx"; import ThemeToggle from "../ui/ThemeToggle.jsx"; import { keepButtonDrawn } from "../lib/gsi.js"; import Logo from "../ui/Logo.jsx"; import { MotionToggle, Ticket, Flag, sz, useTier } from "../ui/ui.jsx"; import { landing, motionTier } from "../theme/fx.js"; import { Fail } from "../ui/parts.jsx";

export const EXAMS = ["University semester", "GATE", "JEE", "NEET", "Other"], LANGS = ["English", "Hindi", "Telugu"];
export const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } };

// ---- The road to exam day. All words and controls are here; landing-motion.js, when motion is allowed, only sets the page moving (data-live). ----
// Without it the same markup is an ordinary page: the headline, the wordmark, four steps and the account card.
const STEPS = [
  ["Answer first.", "Every session starts with a question. You choose an answer before you see anything."],
  ["Say how sure you are.", "Guessing, fairly sure or certain. FocusFlow uses this to decide what you revise first."],
  ["Then learn why.", "The reason comes after your answer, and your next review is planned around it."],
  ["Planned to your exam day.", "Add your exam date. Each day’s tasks are planned backwards from it, and each task says why it is there."],
];
// The words that stand on the road, each with the label under it. They are decoration; the steps say the same in full.
const WORDS = [["Answer", "first"], ["Sure?", "say how sure"], ["Why", "then learn"], ["Exam day", "planned to it"]];
const INK = { fill: "none", stroke: "var(--oxblood)", strokeWidth: 8, strokeLinecap: "round", strokeLinejoin: "round" };
const DRAWN = {
  bubble: <><circle cx="60" cy="60" r="52" {...INK} fill="var(--cream)" /><circle cx="60" cy="60" r="34" fill="var(--amber)" /><path d="M38 62 L54 78 L84 42" {...INK} strokeWidth="10" /></>,
  clock: <><circle cx="60" cy="60" r="52" {...INK} fill="var(--cream)" /><path d="M60 28 V62 L84 74" {...INK} strokeWidth="9" /><circle cx="60" cy="60" r="7" fill="var(--crimson)" /></>,
  book: <><rect x="16" y="14" width="88" height="94" {...INK} fill="var(--cream)" /><path d="M34 40H86M34 58H86M34 76H66" {...INK} strokeWidth="7" /><rect x="16" y="14" width="16" height="94" {...INK} fill="var(--amber)" /></>,
  pencil: <><path d="M20 100 L30 70 L82 18 L102 38 L50 90 Z" {...INK} fill="var(--amber)" /><path d="M30 70 L50 90 L20 100 Z" {...INK} fill="var(--cream)" /></>,
};
const Road = () => (<div className="view" aria-hidden="true"><div className="haze" /><div className="sun" /><div className="ground"><i /></div><div className="fog" />
  <div className="road"><div className="cl"><i /></div><i className="ed" /><i className="ed" /><div className="lane"><div className="wm"><span>{[..."focusflow"].map((c, i) => <b key={i} style={{ "--i": i }}>{c}</b>)}</span></div></div></div>
  <div className="stand">{WORDS.map(([w, s]) => <div className="wd" key={w}><div className="ext">{t(w)}</div><br /><div className="tag">{t(s)}</div></div>)}
    {["bubble", "pencil", "clock", "book", "clock", "bubble"].map((k, i) => <svg className="stk" key={i} viewBox="0 0 120 120">{DRAWN[k]}</svg>)}</div></div>);

// ---- One example question. Nothing is recorded and nothing is sent. ----
const OPTIONS = ["Zero", "9.8 m/s² downward", "9.8 m/s² upward", "Its maximum value"], RIGHT = 1, SURE = ["Guessing", "Fairly sure", "Certain"];
const SAID = [["You were guessing, and the answer was B.", "You were guessing, and you were right."], ["You were fairly sure, and the answer was B.", "You were fairly sure, and you were right."], ["You were certain, and the answer was B.", "You were certain, and you were right."]];
// The arrow keys move between the choices without choosing, because the second choice shows the result at once. Space or Enter chooses.
function Choices({ id, list, at, set, off, big }) {
  const move = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...e.currentTarget.children]; if (!d) return;
    e.preventDefault(); all[(all.indexOf(document.activeElement) + d + all.length) % all.length].focus(); };
  return (<div role="radiogroup" aria-labelledby={id} className={big ? "tq-o" : "tq-s"} onKeyDown={move}>{list.map((x, i) => (
    <button type="button" role="radio" className="lk" key={x} aria-checked={at === i} tabIndex={i === Math.max(at, 0) ? 0 : -1} disabled={off} onClick={() => set(i)}><span className="ob" aria-hidden="true"><span>{big && "ABCD"[i]}</span></span>{t(x)}</button>))}</div>);
}
function Question({ dlg, onAccount }) {
  const said = useRef(), [a, setA] = useState(-1), [s, setS] = useState(-1), [shown, setShown] = useState(false), done = a >= 0 && s >= 0, right = a === RIGHT;
  useEffect(() => { if (!done) return; const id = setTimeout(() => setShown(true), motionTier() === "reduced" ? 0 : 380); return () => clearTimeout(id); }, [done]);
  useEffect(() => { if (shown) said.current.focus({ preventScroll: true }); else if (dlg.current.open) dlg.current.querySelector("[role=radio]").focus(); }, [shown]);
  const reset = () => { setA(-1); setS(-1); setShown(false); };
  const trap = e => { if (e.key !== "Tab") return; const all = [...dlg.current.querySelectorAll("button:not([disabled],[tabindex='-1'])")].filter(x => !x.closest("[inert]")), [from, to] = e.shiftKey ? [all[0], all.at(-1)] : [all.at(-1), all[0]];
    if (document.activeElement === from) { e.preventDefault(); to.focus(); } };
  return (<dialog ref={dlg} className="tq" role="dialog" aria-modal="true" aria-labelledby="tq-l" onClose={reset} onKeyDown={trap}>
    <button type="button" className="lk tq-x" data-on={shown || undefined} onClick={() => dlg.current.close()}>{t("Close")}</button>
    <div className="tq-in" inert={shown ? "" : undefined}><p className="lab acc"><span id="tq-l">{t("Example question")}</span>{" · "}{t("Physics · Kinematics")}</p>
      <h2 id="tq-q">{t("A ball is thrown straight up. At its highest point, what is its acceleration?")}</h2>
      <Choices id="tq-q" list={OPTIONS} at={a} set={i => done || setA(i)} big />
      <h3 className="lab" id="tq-c">{t("How sure are you?")}</h3><Choices id="tq-c" list={SURE} at={s} set={i => done || setS(i)} off={a < 0} />
      <p>{t("Choose one answer, then say how sure you are. No account is needed.")}</p></div>
    {shown && <div className="vd" data-right={right || undefined}><i /><div className="vd-t"><p className="lab" id="vd-k">{t(SAID[s][+right])}</p><h2 className="H" ref={said} tabIndex={-1} aria-describedby="vd-k vd-w">{right ? t("Correct.") : t("Not quite.")}</h2>
      <p id="vd-w">{t("Why B is right. Gravity acts throughout the flight, so the acceleration stays 9.8 m/s² downward even when the speed is zero.")}</p>
      {a === 0 && <p>{t("A common mistake is to think that zero speed means zero acceleration.")}</p>}
      <div className="row"><Ticket onClick={() => { dlg.current.close(); onAccount(); }}>{t("Do this with your own notes")}</Ticket><button type="button" className="lk" onClick={reset}>{t("Try again")}</button></div>
      <p className="small">{t("This is an example question. In FocusFlow, your questions come from your own notes.")}</p></div></div>}
  </dialog>);
}

export default function Landing({ onDone }) {
  const [mode, setMode] = useState("register"), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [show, setShow] = useState(false), [f, setF] = useState({ email: "", password: "" });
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
    catch (e) { setErr(e.message); setBusy(false); }
  }
  useEffect(() => { if (!gid) return; let stop; const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
    s.onload = () => { if (!gref.current) return; window.google.accounts.id.initialize({ client_id: gid, callback: r => finish("/auth/google", { credential: r.credential }) });
      stop = keepButtonDrawn(gref.current, window.google.accounts.id); };
    document.head.appendChild(s); return () => { s.onload = null; stop?.(); s.remove(); }; }, []);
  const reg = mode === "register", set = k => e => setF({ ...f, [k]: e.target.value });
  const to = m => { setMode(m); setErr(""); const el = document.getElementById("em"); el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true }); };
  // Hindi and Telugu are set in Noto Sans, which has no width axis, so nothing is narrowed or stretched for them.
  return (<div ref={landRef} className={locale() === "en-GB" ? "lp land en" : "lp land"}><main className="rd"><a className="skip" href="#signin" onClick={e => { e.preventDefault(); to("login"); }}>{t("Skip to sign in")}</a>
    <Road />
    <nav className="pill" aria-label={t("Main")}><Logo size={34} /><button type="button" className="lk" onClick={() => to("login")}>{t("Sign in")}</button><button type="button" className="tk" onClick={() => to("register")}>{t("Create account")}</button></nav>
    <div className="head"><h1 className="H">{t("Answer first.")} <span className="hi"><i aria-hidden="true" /><span>{t("Then learn why.")}</span></span></h1>
      <p>{t("A study coach for GATE, JEE, NEET and university exams")}</p><p className="live">{t("Scroll to travel to your exam day.")}</p></div>
    <div className="hint live" aria-hidden="true"><i />{t("Scroll down")}</div>
    <div className="try tk-stub"><Ticket aria-haspopup="dialog" onClick={() => dlg.current.showModal()}>{t("Try one question")}</Ticket></div>
    <div className="days live" aria-hidden="true"><div className="n num">120</div><div className="lab">{t("days to your exam")}</div><div>{t("Example")}</div></div>
    <ol className="caps">{STEPS.map(([head, text], i) => <li className="cap" key={head}><p className="lab acc">{t("Step {n}", { n: i + 1 })}</p><h2 className="H">{t(head)}</h2><p>{t(text)}</p></li>)}</ol>
    <div className="prog live" aria-hidden="true"><i /><b /><b /><b /><b /></div>
    <section className="end" id="signin" aria-labelledby="mode"><div className="end-m"><h2 className="H" id="mode">{reg ? t("Create your account.") : t("Sign in")}</h2>
      {reg && <p>{t("Add your own notes and your exam date. FocusFlow plans each day from there.")}</p>}
      <form className="signin" onSubmit={e => { e.preventDefault(); finish("/auth/" + mode, { email: f.email.trim(), password: f.password }); }}>
        <label htmlFor="em" className="fd">{t("Email address")}</label>
        <input id="em" className="in" type="email" value={f.email} onChange={set("email")} placeholder={t("name@example.com")} required autoComplete="email" />
        <label htmlFor="pw" className="fd" style={{ marginTop: 6 }}>{t("Password")}{reg ? t(" (at least eight characters)") : ""}</label>
        <div className="pw"><input id="pw" className="in" type={show ? "text" : "password"} value={f.password} onChange={set("password")} placeholder={t("Your password")} required minLength={reg ? 8 : undefined} maxLength={reg ? 72 : undefined} autoComplete={reg ? "new-password" : "current-password"} />
          <button type="button" className="lk" aria-pressed={show} onClick={() => setShow(!show)}>{show ? t("Hide password") : t("Show password")}</button></div>
        {err && <Fail m={err} />}
        <Ticket type="submit" busy={busy} style={{ marginTop: 14 }}>{busy ? (reg ? t("Creating account…") : t("Signing in…")) : reg ? t("Create account") : t("Sign in")}</Ticket>
        {gid && <><div className="small" style={{ margin: "8px 0" }}>{t("or")}</div><div ref={gref} style={{ minWidth: 0, width: "100%" }} /></>}
      </form>
      <button type="button" className="lk" onClick={() => { setMode(reg ? "login" : "register"); setErr(""); }}>{reg ? t("Already have an account? Sign in") : t("Create account")}</button>
      <p className="small">{t("FocusFlow supports your study. It does not replace your teachers or your textbooks.")}</p>
      <div className="row"><a className="lk" href="#privacy">{t("Privacy notice (draft)")}</a><MotionToggle /></div></div>
      <div className="end-s lab" aria-hidden="true"><span>{t("FocusFlow account")}</span></div></section></main>
    <Question dlg={dlg} onAccount={() => to("register")} /></div>);
}

// Step 2 of 2: the exam, its date and the language of explanations. The timetable is worked backwards from the date.
export function Setup({ onDone }) {
  const [f, setF] = useState({ exam: EXAMS[1], examDate: "", language: t("English") }), [when, setWhen] = useState(localStorage.getItem("ff.when") || ""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { document.title = t("Your exam · FocusFlow"); }, []);
  // "Save and add a file" saves the same form and opens Materials; the ordinary button skips that step. It comes first, so Enter uses it.
  async function save(e) {
    const next = e.nativeEvent.submitter?.value; e.preventDefault(); setErr("");
    if (!f.examDate) return setErr(t("Choose your exam date."));
    if (f.examDate < todayStr()) return setErr(t("The exam date is in the past. Choose a date from today onwards."));
    setBusy(true);
    try { const d = await api("/me", { method: "PATCH", json: { ...f, timezone: tz() } }); session.set(d.user); try { localStorage.setItem("ff.when", when.trim().slice(0, 80)); } catch { /* optional */ } if (next) history.replaceState(null, "", next); onDone(); }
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
        <h2 className="lab acc" style={{ marginTop: 26 }}>{t("Your first file")}</h2><p>{t("Cards and questions are written from your own files. You can add one now or later, in Materials.")}</p>
        {err && <div style={{ marginTop: 16 }}><Fail m={err} /></div>}
        <div className="row" style={{ marginTop: 26 }}><div className="tk-wrap" style={{ flex: "1 1 300px" }}><Ticket type="submit" busy={busy}>{busy ? t("Saving…") : t("Save and continue")}</Ticket></div>
          <button type="submit" className="lk" value="#app/materials" disabled={busy}>{t("Save and add a file")}</button></div></section>
    </form></main><div className="scallop" aria-hidden="true" /></div>);
}
