import { useEffect, useReducer, useRef, useState } from "react";
import { manualScroll, pageChanged, stamp } from "./lib/nav.js";
import ThemeToggle from "./ui/ThemeToggle.jsx";
import { api, session } from "./lib/api.js";
import { list, said, t, tn } from "./lib/i18n.js";
import { useAsync, GroundCtx, useGround } from "./lib/hooks.js";
import Logo from "./ui/Logo.jsx";
import { Count, Flag, Ticket } from "./ui/ui.jsx";
import Session, { clearSavedSession, savedSession } from "./screens/Session.jsx";
import Test, { savedTest } from "./screens/Test.jsx";
import { GROUND_OF } from "./theme/tokens.js";
import { nextChange, todayView } from "../../shared/studyday.js";
import { dayName, examFlag, longDay, weekOf, weekdayWord } from "./lib/dates.js";
import { travelled } from "./lib/road.js";
import { whyToday } from "./lib/session.js";
import { verdict } from "./lib/planform.js";
import { Title, Empty, Failed, Load, KIND } from "./ui/shellkit.jsx";
import Length from "./screens/Length.jsx";
import Plan from "./screens/Plan.jsx";
import Materials from "./screens/Materials.jsx";
import Learn from "./screens/Learn.jsx";
import Progress from "./screens/Progress.jsx";
import Rooms from "./screens/Rooms.jsx";
import Settings from "./screens/Settings.jsx";
import Help from "./screens/Help.jsx";
import Notebook from "./screens/Notebook.jsx";

const NAV = [["today", "Today"], ["plan", "Plan"], ["progress", "Progress"], ["materials", "Materials"]];
const MENU = [["learn", "Learn"], ["practice", "Practice"], ["notebook", "Notebook"], ["materials", "Materials"], ["rooms", "Rooms"], ["settings", "Settings"], ["help", "Help"]];
const TITLES = { today: "Today", length: "How long today?", plan: "Plan", progress: "Progress", materials: "Materials", learn: "Learn", practice: "Practice", rooms: "Rooms", settings: "Settings", help: "Help", notebook: "Notebook", session: "Practice session", test: "Mock test" };
const parse = () => location.hash.replace(/^#app\/?/, "").split("?")[0] || "today";

// The menu. Close, Escape and a press outside it return the focus to the button that opened it; a link moves on to its page instead.
function MenuSheet({ open, onClose, route, onSignOut }) {
  const ref = useRef(), from = useRef();
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) { from.current = document.activeElement; d.showModal(); } if (!open && d.open) d.close(); }, [open]);
  const back = () => { ref.current?.close(); onClose(); from.current?.focus?.(); };
  const outside = e => { const b = ref.current.getBoundingClientRect(); return e.target === ref.current && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom); };
  return (<dialog ref={ref} className="sheet" aria-label={t("Menu")} onCancel={e => { e.preventDefault(); back(); }} onClick={e => { if (outside(e)) back(); }}>
    <div className="sheet-h"><span className="lab">{t("Menu")}</span><button type="button" className="lk" onClick={back}>{t("Close")}</button></div>
    <nav aria-label={t("More pages")} className="ops">{MENU.map(([k, l]) => <a key={k} href={`#app/${k}`} aria-current={route === k ? "page" : undefined} onClick={onClose}>{t(l)}</a>)}</nav>
    <button type="button" className="lk sheet-out" onClick={() => { onClose(); onSignOut(); }}>{t("Sign out")}</button></dialog>);
}

// Line drawings for the tabs and the Menu button, 24 by 24.
const ICON = { today: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></>, plan: <><rect x="3" y="5" width="18" height="16" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  progress: <path d="M4 20V13M10 20V7M16 20V11M22 20V3" />, materials: <path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7" />, menu: <path d="M4 7h16M4 12h16M4 17h16" /> };
const Icon = ({ k }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{ICON[k]}</svg>;
const Tabs = ({ route }) => (<nav className="tabs" aria-label={t("Sections")}>{NAV.map(([k, l]) => <a key={k} href={`#app/${k}`} className="tab" aria-current={route === k ? "page" : undefined}><Icon k={k} /><span>{t(l)}</span></a>)}</nav>);
const MenuButton = ({ className, onOpen }) => <button type="button" className={className} aria-haspopup="dialog" onClick={onOpen}><Icon k="menu" /><span className="lb">{t("Menu")}</span></button>;

// The road to the exam: teal behind, crimson ahead, and a flag at today. The day count beside it says the same in words, so this is drawn for the eye only.
const Road = ({ share }) => share == null ? null : <div className="way" aria-hidden="true" data-end={share > .9 || undefined} style={{ "--p": `${(share * 100).toFixed(2)}%` }}><i /><b /></div>;
// The number is set larger wherever the learner's language puts it.
const counted = (text, n) => { const [before, after] = text.split(String(n)); return after === undefined ? text : <>{before}<b>{n}</b>{after}</>; };
const DaysChip = ({ n }) => (<span className="dchip" data-words={n < 1 || undefined}><span className="dl">{n > 1 ? counted(t("{n} days to exam", { n }), n) : examFlag(n)}</span>
  <span className="ds" aria-hidden="true">{n > 0 ? counted(tn(n, "{n} day", "{n} days"), n) : examFlag(n)}</span></span>);

// The time now, refreshed each minute, at the next boundary (rollover, 18:00, the stop time, midnight) and when the tab is shown again.
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { let timer;
    const tick = () => { const t0 = Date.now(), u = session.user() || {}; setNow(t0); clearTimeout(timer);
      timer = setTimeout(tick, Math.min(60_000 - (t0 % 60_000), nextChange(t0, u.timezone, u.rolloverHour, u.stopHour))); };
    const shown = () => { if (document.visibilityState === "visible") tick(); };
    tick(); addEventListener("focus", shown); document.addEventListener("visibilitychange", shown);
    return () => { clearTimeout(timer); removeEventListener("focus", shown); document.removeEventListener("visibilitychange", shown); }; }, []);
  return now;
}
const viewNow = (u, now) => todayView({ examDate: u?.examDate, now, timezone: u?.timezone, rollover: u?.rolloverHour, stop: u?.stopHour });

function Frame({ route, ground, onSignOut, children }) {
  const [open, setOpen] = useState(false), [, redraw] = useReducer(n => n + 1, 0), u = session.user(), v = viewNow(u, useNow()), share = travelled(u?.planStart, u?.examDate, v.calendarDate), menu = () => setOpen(true);
  useEffect(() => setOpen(false), [route]);
  // The first plan is made after sign-in, once there is material. Until its start date is known, each page asks for it.
  useEffect(() => { if (session.user()?.planStart) return; let live = true;
    api("/me").then(d => { const now = session.user(); if (live && now && d?.user?.planStart) { session.set({ ...now, planStart: d.user.planStart }); redraw(); } }, () => { /* no road is shown */ }); return () => { live = false; }; }, [route]);
  return (<div className="app" data-ground={ground} data-script={["Hindi", "Telugu"].includes(u?.language) ? "indic" : undefined}><a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById("main")?.focus(); }}>{t("Skip to content")}</a>
    <header className="top shell" data-ground="cream"><div className="nbar"><a href="#app/today" className="brand" aria-label={t("Focus Flow, Today")}><Logo size={36} /></a>
      <Tabs route={route} />{share != null && <DaysChip n={v.daysToExam} />}<ThemeToggle /><MenuButton className="ib" onOpen={menu} /></div><Road share={share} /></header>
    <main id="main" className="page" data-route={route} tabIndex={-1}>{children}</main>
    <div className="dock shell" data-ground="cream"><Road share={share} /><div className="dock-in"><Tabs route={route} /><MenuButton className="tab" onOpen={menu} /></div></div>
    <div className="scallop" aria-hidden="true" />
    <MenuSheet open={open} onClose={() => setOpen(false)} route={route} onSignOut={onSignOut} /></div>);
}

/* ---------- Today ---------- */
function Today() {
  // What shows is a pure function of the exam date, the time now, the learner's time zone, rollover hour and stop time (shared/studyday.js).
  const u = session.user(), v = viewNow(u, useNow()), days = v.daysToExam, eve = v.mode === "eve", over = v.mode === "passed", late = v.mode === "late";
  const [min] = useState(+localStorage.getItem("ff.minutes") || 25), mode = localStorage.getItem("ff.mode") === "recall" ? "recall" : "both", sv = savedSession(), when = localStorage.getItem("ff.when");
  useGround(eve || late || v.mode === "examday" ? "teal" : null);
  // /today comes first: it re-plans a plan made before today, so a missed day changes nothing the learner has to see. Fetched again when the study day or the view changes.
  const s = useAsync(async () => { if (late || over || v.mode === "examday") return null; const now = await api("/today"); return [...await Promise.all([api(`/session?minutes=${eve ? 25 : min}&mode=${eve ? "recall" : mode}${eve ? "&only=returning" : ""}`), api("/plan")]), now]; }, [eve, min, mode, v.mode, v.studyDate]);
  if (late) return (<div className="stack" style={{ maxWidth: 620 }}>{examFlag(v.daysToExam) && <Flag tone="amber">{examFlag(v.daysToExam)}</Flag>}<Title m={44} x={96} style={{ marginTop: 14 }}>{t("It is late. Stop and sleep.")}</Title>
    <p className="sub" style={{ marginTop: 16 }}>{t("No new tasks are shown between {stopAt} and {rolloverAt}. The next study day opens at {rolloverAt}.", { stopAt: v.stopAt, rolloverAt: v.rolloverAt })}</p>
    <p className="small" style={{ marginTop: 12 }}>{t("The stop time and the start of the study day are set in Settings.")}</p><div className="row" style={{ marginTop: 8 }}><a className="lk" href="#app/settings">{t("Open Settings")}</a></div></div>);
  if (!over && v.mode !== "examday") { if (s.loading) return <Load>{t("Loading today’s session…")}</Load>; if (s.error) return <Failed title={t("Today")} s={s} />; }
  const [{ recall, mixed, minutes, dueCount, returning }, plan, now] = s.data || [{ recall: [], mixed: [] }, null, {}], today = v.studyDate, total = recall.length + mixed.length;
  const dayPlan = now.day || plan?.days?.find(d => d.date === today), planned = now.source === "planner" && dayPlan?.tasks?.length ? dayPlan : null, next = plan?.days?.find(d => d.date > today && !d.rest && d.tasks?.length), week = weekOf(today);
  if (over) return (<div className="stack" style={{ maxWidth: 620 }}><Title m={44} x={96}>{t("Exam date passed")}</Title><p className="sub">{t("The exam date you set was {v1}. Set the next one in Settings and the plan will be worked backwards from it.", { v1: longDay(String(u.examDate).slice(0, 10)) })}</p><div className="tk-wrap"><Ticket href="#app/settings">{t("Open Settings")}</Ticket></div></div>);
  if (v.mode === "examday") return (<div className="cols" style={{ "--a": "5fr", "--b": "6fr", "--gap": "80px" }}><section><Flag tone="amber">{t("Exam today")}</Flag><Title m={44} x={96} style={{ marginTop: 14 }}>{t("Exam day")}</Title>
    <p className="sub" style={{ marginTop: 16 }}>{t("No session is planned for today. Take what you need to the centre and arrive early.")}</p></section></div>);
  if (eve) { const m = Math.max(1, Math.round(recall.length * .8));
    return (<div className="cols" style={{ "--a": "6fr", "--b": "5fr", "--gap": "80px" }}><section><Flag tone="amber">{t("Exam tomorrow")}</Flag><Title m={40} x={76} style={{ marginTop: 14, lineHeight: .92 }}>{t("Tonight is for calm")}</Title>
      <p className="sub" style={{ marginTop: 16, maxWidth: 440 }}>{t("No new material tonight. The evening is for a light review and for rest.")}</p></section>
      <section style={{ paddingTop: 24 }}><div className="rule">
        {v.timeline.map(x => { const [head, text] = { review: [recall.length ? t("Light review, {n} min", { n: m }) : t("Light review, none"), recall.length ? t("Only the answers you were sure about and got wrong") : t("No answer is waiting to be rechecked, so there is nothing to review")], prepare: [t("Prepare, 5 min"), t("Admit card, pens, route to the centre")], stop: [t("Stop"), t("Put the books away for the night")] }[x.key];
          return <div key={x.key} className="eve-row" data-state={x.state} aria-current={x.state === "now" ? "time" : undefined}><div className="N big">{x.at}</div><div><div className="N t">{head} <span className="E">{{ past: t("Past"), now: t("Now"), next: t("Next") }[x.state]}</span></div><div style={{ fontSize: "1rem" }}>{text}</div></div></div>; })}</div>
        {recall.length > 0 && <div className="tk-wrap" style={{ marginTop: 24 }}><Ticket href="#app/session?mode=recall&minutes=25&only=returning">{t("Begin light review")}</Ticket></div>}</section></div>); }
  const topics = [...new Set((planned ? planned.tasks : [...recall, ...mixed]).map(x => x.topic))].slice(0, 3), title = topics.length ? list(topics.map(said)) : t("Today’s practice");
  const reason = whyToday({ returning, dueCount, mixed: mixed.length, mode }), planReason = said(dayPlan?.tasks?.[0]?.reason);
  return (<div className="today cols" style={{ "--a": "7fr", "--b": "5fr" }}><section>
    <div className="row lg-only" style={{ gap: 20 }}>{examFlag(days) && <Flag>{examFlag(days)}</Flag>}<span className="E">{longDay(today)}</span></div>
    <div className="E sm-only" style={{ marginTop: 12 }}>{longDay(today)}</div>
    <Title m={60} x={132} style={{ marginTop: 12 }}>{t("Today")}</Title>
    {total || planned ? <><section className="sess" aria-label={t("Recommended session")}><div className="sess-main"><Flag tone="amber">{sv ? t("In progress") : t("Start here")}</Flag><div className="tp">{title}</div><div className="big"><Count n={planned ? planned.minutes : minutes} /> {t("min")}</div>
        <div style={{ fontSize: "1.1875rem" }}>{!total ? t("No cards for these topics yet. Study them from your own material, then mark the day complete in the plan.") : mode === "recall" ? tn(recall.length, "{n} card, review only", "{n} cards, review only") : t("{cards} and {questions}", { cards: tn(recall.length, "{n} card", "{n} cards"), questions: tn(mixed.length, "{n} mixed question", "{n} mixed questions") })}</div></div>
        <div className="sess-why"><strong>{t("Why today")}:</strong> {planned ? planReason : reason}{!planned && planReason && <p style={{ marginTop: 8 }}>{planReason}</p>}</div></section>
      <div className="row" style={{ marginTop: 22, gap: "12px 28px", alignItems: "center" }}><div className="tk-wrap" style={{ flex: "1 1 320px" }}>
        {sv ? <Ticket href="#app/session">{t("Continue session")}</Ticket> : total ? <Ticket href={`#app/session?minutes=${min}&mode=${mode}`}>{t("Begin session")}</Ticket> : <Ticket href="#app/plan">{t("Open the plan")}</Ticket>}</div>
        {total > 0 && <a className="lk" href="#app/length">{t("Change length")}</a>}{sv && <a className="lk" href={`#app/session?new=1&minutes=${min}&mode=${mode}`} onClick={clearSavedSession}>{t("Start a new session instead")}</a>}</div>
      {when && <p className="small" style={{ marginTop: 14 }}>{t("You planned to study: {when}.", { when: when })}</p>}
      {now.feasibility?.shortfallHours > 0 && <p className="small" style={{ marginTop: 14 }}><strong>{verdict(now.feasibility)}</strong> <a className="lk" href="#app/plan">{t("See what was left out")}</a></p>}</>
      : <div style={{ marginTop: 26 }}><Empty title={t("Nothing is due today.")} text={dueCount ? t("Choose a different length.") : t("Add study material and the first session is written from it.")} actions={<><Ticket href="#app/materials">{t("Add study material")}</Ticket><a className="lk" href="#app/length">{t("Change length")}</a></>} /></div>}</section>
    <aside style={{ paddingTop: 62 }}><h2 className="lab">{t("Next")}</h2>
      {next ? <div className="next"><div className="tn">{said(next.tasks[0].topic)}</div><div className="big">{next.minutes} {t("min")} {"→"} {weekdayWord(next.date)}</div><div style={{ fontSize: "1.0625rem" }}>{said(next.tasks[0].reason) || (KIND[next.tasks[0].kind] ? t(KIND[next.tasks[0].kind]) : "")}</div></div>
        : <div className="next"><p className="small">{plan ? t("No later day with a session is planned.") : t("Your timetable appears here once it is built.")} <a className="lk" href="#app/plan">{t("Open the plan")}</a></p></div>}
      <h2 className="lab" style={{ marginTop: 34 }}>{t("This week")}</h2>
      <div className="rl week" style={{ marginTop: 12 }} role="list">{week.map(d => { const p = plan?.days?.find(x => x.date === d), st = d === today ? t("Today") : p?.status === "done" ? t("Done") : p?.status === "short" ? t("Short") : p?.rest ? t("Rest") : p?.minutes ? t("{n} min", { n: p.minutes }) : "–";
        return <div key={d} role="listitem" aria-current={d === today ? "date" : undefined}><span className="lb">{dayName(d)}</span><span className="nm">{d === today ? <span className="hl" style={{ margin: 0 }}>{st}</span> : st}</span></div>; })}</div>
      <p className="small" style={{ marginTop: 28, maxWidth: 440 }}>{t("The order comes from your topics and your recent answers. You can shorten or defer any session from the plan.")}</p></aside></div>);
}


/* ---------- Practice chooser ---------- */
function Practice() {
  const s = useAsync(() => api("/session?minutes=25"), []), tst = savedTest();
  if (s.loading) return <Load>{t("Loading practice…")}</Load>; if (s.error) return <Failed title={t("Practice")} s={s} />;
  const { recall, mixed, dueCount } = s.data;
  const Row = ({ href, n, head, text, off }) => off ? <div className="op big" style={{ opacity: .7 }}><b className="l">{n}</b><span className="t"><b>{head}</b> <span className="small">{text}</span></span></div>
    : <a className="op big" href={href} style={{ textDecoration: "none" }}><b className="l">{n}</b><span className="t"><b>{head}</b> <span className="small">{text}</span></span></a>;
  return (<div className="cols" style={{ "--a": "5fr", "--b": "6fr", "--gap": "80px" }}><section><Title m={44} x={76}>{t("Practice")}</Title><p className="sub" style={{ marginTop: 16, maxWidth: 430 }}>{t("Choose a useful session. Each one asks for your answer, and how sure you are, before it shows the explanation.")}</p></section>
    <section style={{ paddingTop: 20 }}><div className="ops">
      <Row n="1" head={t("Review due cards")} off={!dueCount} href="#app/session?mode=recall&minutes=25" text={dueCount ? tn(dueCount, "{n} concept due, about {minutes} min", "{n} concepts due, about {minutes} min", { minutes: Math.max(1, Math.round(recall.length * .8)) }) : t("No cards are due right now")} />
      <Row n="2" head={t("Mixed practice")} off={!mixed.length} href="#app/session?mode=mixed&minutes=25" text={mixed.length ? tn(mixed.length, "{n} question, about {minutes} min", "{n} questions, about {minutes} min", { minutes: mixed.length * 2 }) : t("Add study material to create questions")} />
      <Row n="3" head={t("Mock test")} href="#app/test" text={(tst ? t("Up to 10 questions from your material, each with a certainty level. A paper is waiting for you to resume.") : t("Up to 10 questions from your material, each with a certainty level. A practice simulation, not an exam replica."))} /></div></section></div>);
}








export default function Shell({ onSignOut }) {
  const [r, setR] = useState(parse()), [over, setOver] = useState(null), at = useRef(r);
  // A change of address moves between pages with a short fade, and a direction where the depth changes (see nav.js); the browser's own scroll restoring is replaced by nav.js, which knows when the new page is in place.
  useEffect(() => { if (!location.hash.startsWith("#app")) history.replaceState(null, "", "#app/today"); stamp(); manualScroll(true); at.current = parse(); setR(at.current);
    const h = () => { if (!location.hash.startsWith("#app")) return; const to = parse(), from = at.current; at.current = to; pageChanged(from, to, () => setR(to)); };
    addEventListener("hashchange", h); return () => { removeEventListener("hashchange", h); manualScroll(false); }; }, []);
  useEffect(() => { document.documentElement.dataset.text = localStorage.getItem("ff.text") || ""; document.documentElement.dataset.motion = localStorage.getItem("ff.motion") || ""; }, []);
  useEffect(() => { document.title = `${t(TITLES[r] || "Today")} · FocusFlow`; }, [r]);
  const V = { today: Today, length: Length, learn: Learn, practice: Practice, plan: Plan, materials: Materials, progress: Progress, rooms: Rooms, settings: Settings, help: Help, notebook: Notebook, session: Session, test: Test }[r] || Today;
  const ground = over || GROUND_OF[r] || "cream";
  return <GroundCtx.Provider value={setOver}><Frame route={r} ground={ground} onSignOut={onSignOut}><V key={r} /></Frame></GroundCtx.Provider>;
}
