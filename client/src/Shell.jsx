import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { io } from "socket.io-client"; import { isStill, manualScroll, pageChanged, stamp } from "./nav.js"; import { flash } from "./fx.js"; import { setPref } from "./theme.js"; import ThemeToggle from "./ui/ThemeToggle.jsx";
import { api, session } from "./api.js"; import { list, loadLanguage, said, t, tn } from "./i18n.js"; import { useAsync, GroundCtx, useGround } from "./hooks.js"; import { Bar, Dialog, Fail } from "./parts.jsx";
import { close as closeRooms, create as createRoom, join as joinRoom, leave as leaveRoom, resume as resumeRoom, myKey, subscribe as watchRoom, validRoom, say, setTimer } from "./rooms.js";
import DatePicker from "./ui/DatePicker.jsx"; import PlanSetup, { Feasibility } from "./PlanSetup.jsx"; import Logo from "./Logo.jsx"; import { Ring, Count, Flag, Skeleton, Stamp, Ticket, Tick, sz } from "./ui.jsx"; import { EXAMS, LANGS, tz } from "./Landing.jsx";
import Session, { clearSavedSession, savedSession } from "./Session.jsx"; import Test, { savedTest } from "./Test.jsx";
import { GROUND_OF } from "./tokens.js"; import { nextChange, todayView } from "../../shared/studyday.js"; import { dayName, daysLeft, examFlag, longDay, shortDay, todayStr, weekOf, weekdayWord } from "./dates.js";
import { PAUSED_LINE, progressLine, groupLines, routesLine, allowanceLine, resetLine, mistakeLine, LENGTHS, UPLOAD, confidenceLine, coverageLine, readingLine, tooBig, hasReadyMaterial, planKey, sessionShape, whyToday, workFirst, retryLine, failureLine, attemptLine, deckState, STATE_FLAG, NOTHING_READ, workingLine, nextTryLine, gapsLine, gapCostLine } from "./session.js";
import { verdict } from "./planform.js"; import Heatmap from "./Heatmap.jsx"; import { cleanPoints } from "./points.js";
import Md from "./Md.jsx";
import Tree from "./tree.js";

const NAV = [["today", "Today"], ["plan", "Plan"], ["progress", "Progress"], ["materials", "Materials"]], DOCK = NAV.slice(0, 3);
const MENU = [["learn", "Learn"], ["practice", "Practice"], ["materials", "Materials"], ["rooms", "Rooms"], ["settings", "Settings"], ["help", "Help"]];
const TITLES = { today: "Today", length: "How long today?", plan: "Plan", progress: "Progress", materials: "Materials", learn: "Learn", practice: "Practice", rooms: "Rooms", settings: "Settings", help: "Help", session: "Practice session", test: "Mock test" };
const parse = () => location.hash.replace(/^#app\/?/, "").split("?")[0] || "today";
const KIND = { cards: "Review cards", test: "Mock test", read: "Read your notes" };

function MenuSheet({ open, onClose, route, onSignOut }) {
  const ref = useRef();
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (<dialog ref={ref} className="sheet" aria-label={t("Menu")} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === ref.current) onClose(); }}>
    <div className="row" style={{ justifyContent: "space-between" }}><span className="lab">{t("Menu")}</span><button type="button" className="lk" onClick={onClose}>{t("Close")}</button></div>
    <nav aria-label={t("More pages")} className="ops" style={{ marginTop: 14 }}>{MENU.map(([k, l]) => <a key={k} href={`#app/${k}`} aria-current={route === k ? "page" : undefined} onClick={onClose}>{t(l)}</a>)}</nav>
    <div style={{ marginTop: 24 }}><button type="button" className="lk" onClick={() => { onClose(); onSignOut(); }}>{t("Sign out")}</button></div></dialog>);
}

// The section tabs. One marker slides under the current tab (transform only); it is measured from the label, so it follows the font and the width.
function Tabs({ items, route }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const nav = ref.current; if (!nav) return;
    const place = () => {
      const lb = nav.querySelector('[aria-current="page"] .lb'), n = nav.getBoundingClientRect();
      if (!lb || !n.width) { nav.dataset.ind = "off"; return; }
      const r = lb.getBoundingClientRect(), v = r.height * .12; // the same band the label used to carry: 12% to 88% of its height
      nav.style.setProperty("--ix", r.left - n.left); nav.style.setProperty("--iy", r.top - n.top - nav.clientTop + v);
      nav.style.setProperty("--iw", r.width); nav.style.setProperty("--ih", r.height - 2 * v); nav.dataset.ind = "on";
    };
    place(); const ro = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null; ro?.observe(nav); document.fonts?.ready.then(place);
    const raf = requestAnimationFrame(() => { nav.dataset.ready = "1"; });
    return () => { ro?.disconnect(); cancelAnimationFrame(raf); };
  }, [route]);
  return (<nav ref={ref} className="rl tabs" aria-label={t("Sections")}><i className="ind" aria-hidden="true" />
    {items.map(([k, l]) => <a key={k} href={`#app/${k}`} className="E" aria-current={route === k ? "page" : undefined}><span className="lb">{t(l)}</span></a>)}</nav>);
}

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
  const u = session.user(), flag = examFlag(viewNow(u, useNow()).daysToExam), [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [route]);
  return (<div className="app" data-ground={ground} data-script={["Hindi", "Telugu"].includes(session.user()?.language) ? "indic" : undefined}><a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById("main")?.focus(); }}>{t("Skip to content")}</a>
    <header className="top"><a href="#app/today" className="brand" aria-label={t("FocusFlow, Today")}><Logo size={40} /></a>
      <Tabs items={NAV} route={route} />
      {flag && <span className="fl pgflag">{flag}</span>}
      <ThemeToggle /><button type="button" className="lk menu" aria-haspopup="dialog" onClick={() => setOpen(true)}>{t("Menu")}</button></header>
    <main id="main" className="page" data-route={route} tabIndex={-1}>{children}</main>
    <div className="dock"><Tabs items={DOCK} route={route} /></div>
    <div className="scallop" aria-hidden="true" />
    <MenuSheet open={open} onClose={() => setOpen(false)} route={route} onSignOut={onSignOut} /></div>);
}
const Title = ({ children, m = 44, x = 120, style }) => <h1 className="H h1" style={{ ...sz(m, x), ...style }}>{children}</h1>;
const Empty = ({ title, text, actions }) => (<div className="stack" style={{ maxWidth: 560 }}><h2 className="lab acc">{title}</h2><p className="sub">{text}</p><div className="row">{actions}</div></div>);
// A page that could not load still says which page it is, and offers another try.
const Failed = ({ title, s }) => <><Title>{title}</Title><div style={{ marginTop: 20 }}><Fail m={s.error} retry={s.retry} /></div></>;
const Load = ({ children }) => <Skeleton label={children} />;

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

/* ---------- How long today? ---------- */
function Length() {
  const [min, setMin] = useState(LENGTHS.includes(+localStorage.getItem("ff.minutes")) ? +localStorage.getItem("ff.minutes") : 25), [low, setLow] = useState(localStorage.getItem("ff.mode") === "recall");
  const save = () => { localStorage.setItem("ff.minutes", min); localStorage.setItem("ff.mode", low ? "recall" : "both"); };
  const NOTE = { 10: t("A short session"), 25: t("Your usual session"), 40: t("Longer, with more mixed questions") };
  return (<form className="cols" style={{ "--a": "5fr", "--b": "6fr", "--gap": "80px" }} onSubmit={e => e.preventDefault()}><section><Title m={44} x={96}>{t("How long today?")}</Title>
    <p className="sub" style={{ marginTop: 16, maxWidth: 430 }}>{t("The session shortens to fit. Anything left over waits for another day, and nothing is counted as missed.")}</p></section>
    <section style={{ paddingTop: 20 }}><div className="ops" role="group" aria-label={t("Session length")}>{LENGTHS.map(m => { const sh = sessionShape(m, low ? "recall" : "both");
      return <button type="button" key={m} className="op big" aria-pressed={min === m} onClick={() => setMin(m)}><b className="l">{m}</b><span className="t"><b>{t("minutes")}</b> <span className="small">{t(sh.questions ? "{note}: up to {cards} and {questions}" : "{note}: up to {cards}", { note: NOTE[m] || t("A medium session"), cards: tn(sh.cards, "{n} card", "{n} cards"), questions: tn(sh.questions, "{n} question", "{n} questions") })}</span></span></button>; })}</div>
      <div className="rule acc" style={{ marginTop: 14, paddingTop: 8 }}><h2 className="lab acc" style={{ fontSize: "1.25rem" }}>{t("Low energy")}</h2>
        <button type="button" className="op" aria-pressed={low} style={{ borderBottom: 0 }} onClick={() => setLow(!low)}><span className="t">{t("Review only: no new questions")}</span></button>
        <p className="small">{t("Cards due today only. Nothing is marked as missed.")}</p></div>
      <div className="tk-wrap" style={{ marginTop: 22 }}><Ticket href={`#app/session?minutes=${min}&mode=${low ? "recall" : "both"}`} onClick={save}>{t("Begin session")}</Ticket></div></section></form>);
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

/* ---------- Plan ---------- */
// Shown only on request. The words come from the model; the days above are unaffected by them.
function ExplainPlan() {
  const [state, setState] = useState({});
  async function ask() { setState({ busy: true }); try { setState(await api("/plan/explain", { method: "POST", json: {} })); } catch (e) { setState({ error: e.message }); } }
  return <div style={{ marginTop: 22, maxWidth: 640 }}>
    {!state.turns && <button type="button" className="lk" disabled={state.busy} onClick={ask}>{state.busy ? t("Writing the explanation…") : t("Explain my plan")}</button>}
    {state.error && <Fail m={state.error} />}
    {state.turns && <section aria-label={t("Explanation of the plan")}><span className="lab acc" style={{ display: "block" }}>{t("Your plan, explained by the AI")}</span>
      {state.turns.map(x => <p key={x.who} style={{ marginTop: 8 }}><strong>{t(x.who)}.</strong> <Md inline>{x.text}</Md></p>)}</section>}
  </div>;
}

function Plan() {
  const [tick] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [msg, setMsg] = useState(""), [local, setLocal] = useState(null), [sel, setSel] = useState(null), s = useAsync(() => api("/plan"), [tick]), u = session.user();
  const decks = useAsync(() => api("/decks"), []), noMaterial = !!decks.data && !hasReadyMaterial(decks.data); // with nothing ready there is nothing to schedule
  const nowPlan = local || s.data, keyNow = planKey(nowPlan), [before, setBefore] = useState(null); // before: the earlier minutes by date, when the timetable was rebuilt since the last visit
  useEffect(() => {
    if (!keyNow) return;
    let prev = null; try { prev = JSON.parse(localStorage.getItem("ff.plan.last")); } catch { /* none kept */ }
    if (prev && prev.key !== keyNow) setBefore(prev.days);
    try { localStorage.setItem("ff.plan.last", JSON.stringify({ key: keyNow, days: Object.fromEntries(nowPlan.days.map(d => [d.date, d.minutes || 0])) })); } catch { /* storage full */ }
  }, [keyNow]);
  if (s.loading) return <Load>{t("Loading the timetable…")}</Load>; if (s.error) return <Failed title={t("Plan")} s={s} />;
  const p = local || s.data, today = todayStr(), n = daysLeft(u?.examDate);
  async function build() { setBusy(true); setErr(""); try { await api("/plan/rebuild", { method: "POST", json: {} }); setLocal(await api("/plan")); } catch (e) { setErr(e.message); } setBusy(false); }
  if (!p) return (<><Title>{t("Plan")}</Title><div style={{ marginTop: 24 }}><Empty title={t("Your plan is not built yet.")} text={t("The plan is worked backwards from your deadline, over your syllabus or the topics in your material. Choose these in Settings, or build it now with what is saved.")}
    actions={<><div className="tk-wrap" style={{ flex: "1 1 280px" }}><Ticket busy={busy} onClick={build}>{busy ? t("Building…") : t("Build my plan")}</Ticket></div><a className="lk" href="#app/settings">{t("Open Settings")}</a>{noMaterial && <a className="lk" href="#app/materials">{t("Add study material")}</a>}</>} /></div>{err && <div style={{ marginTop: 16 }}><Fail m={err} /></div>}</>);
  const week = weekOf(today), by = Object.fromEntries((p.days || []).map(d => [d.date, d])), chosen = sel || (by[today] ? today : week.find(d => by[d]?.tasks?.length) || week[0]), cur = by[chosen];
  const can = { complete: cur && !cur.rest && cur.status !== "done" && chosen <= today, defer: cur && !cur.rest && chosen >= today, shorten: cur && !cur.rest && chosen >= today && cur.minutes > 10, skip: cur && !cur.rest && chosen >= today };
  async function act(action) { setErr(""); setMsg(""); try { setLocal(await api("/plan/day", { method: "PATCH", json: { date: chosen, action } })); setMsg({ complete: t("Marked complete."), defer: t("Moved to the next day."), shorten: t("Shortened."), skip: t("Skipped. Nothing is counted as missed.") }[action]); } catch (e) { setErr(e.message); } }
  const weak = p.weakTopics?.[0]?.topic, more = (p.days || []).filter(d => d.date > week[6]).length;
  return (<><div className="row" style={{ alignItems: "flex-end", justifyContent: "space-between", gap: 40 }}><div><Title m={52} x={120}>{t("Plan")}</Title>
    <p className="sub" style={{ marginTop: 10 }}>{weak ? t("{weak} is the largest gap.", { weak }) : t("Worked out from your deadline, your topics and your results. It is worked out again after each mock test.")}</p></div>
    {examFlag(n) && <Flag className="lg-only" style={{ marginBottom: 10 }}>{examFlag(n)}</Flag>}</div>
    {before && <p role="status" className="small rebuilt">{t("The timetable was rebuilt since you last looked. A day that changed shows how long it was before.")}</p>}
    <div className="wk" role="group" aria-label={t("This week")}>{week.map(d => { const p1 = by[d], on = d === chosen;
      return (<div key={d} className="wk-day" data-sel={on}>{d === today && <Flag tone="amber">{t("Today")}</Flag>}
        <button type="button" className="wk-pick" aria-pressed={on} onClick={() => setSel(d)}><span className="dn">{dayName(d)} {+d.slice(8)}</span></button>
        <div className="wk-body">{before && by[d] && (before[d] ?? 0) !== (by[d].minutes || 0) && <div className="was"><s>{before[d] ?? 0} {t("min")}</s> {"→"} <b>{by[d].minutes || 0} {t("min")}</b></div>}{!p1 ? <div className="why">{t("Not in the plan.")}</div> : p1.rest ? <><div className="tn">{t("Rest day")}</div><div className="why">{said(p1.note) || t("Every seventh day is free.")}</div></>
          : <>{p1.tasks.map((x, i) => <div key={i}><div className="tn">{said(x.topic)}</div><div className="tm">{t("{n} min · {kind}", { n: x.minutes, kind: t(KIND[x.kind] || x.kind) })}</div>{x.reason && <div className="why">{said(x.reason)}</div>}</div>)}
            {p1.status === "done" ? <div className="E" style={{ marginTop: 12, display: "flex", gap: 6, alignItems: "center" }}><Tick />{t("Complete")}</div> : p1.note && <div className="why">{said(p1.note)}</div>}</>}</div></div>); })}</div>
    <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 40, marginTop: 22 }}>
      <div className="rl" role="group" aria-label={t("Actions for {v1}", { v1: longDay(chosen) })} style={{ width: "min(520px,100%)" }}>{[["complete", t("Complete")], ["defer", t("Defer")], ["shorten", t("Shorten")], ["skip", t("Skip")]].map(([k, l]) =>
        <button type="button" key={k} className="E" disabled={!can[k]} onClick={() => act(k)} style={!can[k] ? { opacity: .45, cursor: "not-allowed" } : undefined}><span className="lb">{t(l)}</span></button>)}</div>
      <p className="small" style={{ maxWidth: 520 }}>{t("Actions apply to the selected day, {v1}. The order comes from your topics and your recent answers. The app calculates the timetable.", { v1: shortDay(chosen) })}</p></div>
    <div role="status" className="small" style={{ marginTop: 10, minHeight: 24 }}>{msg}</div>{err && <Fail m={err} />}
    {more > 0 && <p className="small">{tn(more, "{n} more day is planned up to your exam date.", "{n} more days are planned up to your exam date.")}</p>}
    {p.note && <p style={{ marginTop: 22, maxWidth: 640 }}><span className="lab acc" style={{ display: "block" }}>{t("A note from the AI")}</span><Md inline>{p.note}</Md></p>}
    {p.source === "planner" && <ExplainPlan key={keyNow} />}
    {p.feasibility && <div style={{ marginTop: 28, maxWidth: 640 }}><Feasibility report={p.feasibility} /></div>}
    {p.weakTopics?.length > 0 && <section style={{ marginTop: 28, maxWidth: 640 }}><h2 className="lab acc">{t("Topics to work on first")}</h2><div className="stack" style={{ marginTop: 10, "--g": "14px" }}>{p.weakTopics.map(w => <div key={w.topic} className="stack" style={{ "--g": "6px" }}><span className="num">{t("{topic}: accuracy {v1}%", { topic: w.topic, v1: Math.round(w.accuracy * 100) })}</span><Bar v={w.accuracy * 100} label={t("{topic} accuracy", { topic: w.topic })} /></div>)}</div></section>}
    <div className="row" style={{ marginTop: 28 }}><div className="tk-wrap" style={{ flex: "1 1 320px" }}><Ticket href="#app/test">{t("Take a mock test")}</Ticket></div><span className="small" style={{ maxWidth: 380 }}>{t("Its results change what comes next.")}</span></div></>);
}

/* ---------- Materials ---------- */
const STAGE = ["Reading", "Summary", "Cards", "Ready"];
// A file too long to read in one go: the learner says which parts matter.
function Chapters({ deck, onSent, onError }) {
  const [chosen, setChosen] = useState([]), [busy, setBusy] = useState(false);
  async function go() { setBusy(true); try { await api(`/decks/${deck._id}/process`, { method: "POST", json: { chapters: chosen } }); onSent(); } catch (e) { onError(e.message); } setBusy(false); }
  return <fieldset style={{ border: 0, padding: 0, margin: "8px 0" }}><legend className="small">{t("This file is too long to read in one go. Choose the chapters you need first.")}</legend>
    <div style={{ maxHeight: 260, overflowY: "auto", marginTop: 6 }}>{deck.chapters.map((c, i) => <label key={i} className="small" style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 44 }}>
      <input type="checkbox" checked={chosen.includes(i)} onChange={e => setChosen(e.target.checked ? [...chosen, i] : chosen.filter(x => x !== i))} />
      <span>{c.title} <span className="num">({c.from === c.to ? c.from : t("{from} to {to}", { from: c.from, to: c.to })})</span></span></label>)}</div>
    <button type="button" className="lk" disabled={!chosen.length || busy} onClick={go} style={{ opacity: chosen.length ? 1 : .5 }}>{t("Read the chosen chapters")}</button></fieldset>;
}

// The pages of a file that were not read, and what reading only those would cost. Nothing is sent until the learner confirms.
function Gaps({ deck, onSent, onError, onCancel }) {
  const gaps = useAsync(() => api(`/decks/${deck._id}/gaps`), [deck._id]), [busy, setBusy] = useState(false);
  async function go() { setBusy(true); try { await api(`/decks/${deck._id}/retry`, { method: "POST", json: {} }); onSent(); } catch (e) { onError(e.message); } setBusy(false); }
  if (gaps.loading) return <Load>{t("Loading…")}</Load>; if (gaps.error) return <Fail m={gaps.error} />;
  return <div role="group" style={{ margin: "6px 0" }}><div className="small">{gapsLine(gaps.data)}</div><div className="small">{gapCostLine(gaps.data)}</div>
    <button type="button" className="lk" disabled={busy} onClick={go}>{t("Read these pages now")}</button>{" "}<button type="button" className="lk" onClick={onCancel}>{t("Cancel")}</button></div>;
}

function Materials() {
  const [tick, setTick] = useState(0), decks = useAsync(() => api("/decks"), [tick]), allow = useAsync(() => api("/allowance"), [tick]), zone = session.user()?.timezone, [file, setFile] = useState(null), [url, setUrl] = useState(""), [stage, setStage] = useState(-1), [err, setErr] = useState(""), [del, setDel] = useState(null), [busy, setBusy] = useState(false), [over, setOver] = useState(false), [formulas, setFormulas] = useState(false), [reading, setReading] = useState(null), [retry, setRetry] = useState(null), [clock, setClock] = useState(Date.now()), [gapsFor, setGapsFor] = useState(null), [info, setInfo] = useState("");
  useEffect(() => { if (!decks.data?.some(d => deckState(d) === "working")) return; const i = setInterval(() => setClock(Date.now()), 10_000); return () => clearInterval(i); }, [decks.data]);
  useEffect(() => { const s = io();
    s.on("job", e => { if (e.kind === "plan") return; if (e.stage === "retrying") return setRetry(e); setRetry(null); setReading(e.stage === "reading" ? e : null); if (e.stage === "choose" || e.stage === "paused" || e.stage === "confirm") { setStage(-1); setFile(null); setTick(x => x + 1); return; } if (e.stage === "failed") { setErr([said(e.error) || t("The upload failed."), !["service", "fault"].includes(e.cause) && t("Check the file or link, then try again.")].filter(Boolean).join(" ")); setStage(-1); setTick(x => x + 1); } else { setStage({ stored: 0, reading: 0, extracting: 0, summarising: 1, group: 1, cards: 2, checking: 2, tagging: 2, ready: 3 }[e.stage] ?? 0); if (e.stage === "ready") { setTick(x => x + 1); setFile(null); setUrl(""); } } });
    return () => s.disconnect(); }, []);
  async function send(body) { setErr(""); setInfo(""); setRetry(null); setStage(0); try { const out = await api("/upload", { method: "POST", body }); if (out?.duplicate) { setStage(-1); setFile(null); setTick(x => x + 1); setInfo(t("That file was added before (“{title}”). Its earlier results are shown, and no model call was made.", { title: out.title })); } } catch (x) { setErr(x.message); setStage(-1); } }
  const drop = e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) setFile(f); }, working = stage >= 0 && stage < 3;
  async function remove() { setBusy(true); try { await api(`/decks/${del._id}`, { method: "DELETE" }); setDel(null); setTick(x => x + 1); } catch (x) { setErr(x.message); setDel(null); } setBusy(false); }
  return (<><div className="cols" style={{ "--a": "5fr", "--b": "6fr", "--gap": "72px" }}><section><Title m={44} x={72}>{t("Materials")}</Title>
    <p className="sub" style={{ marginTop: 12, maxWidth: 440, fontSize: "1.1875rem" }}>{t("Cards and questions are written from your own files. Delete a file and what was made from it goes too.")}</p>
    {allowanceLine(allow.data) && <p className="small" style={{ marginTop: 10 }}><strong>{allowanceLine(allow.data)}</strong>. {resetLine(allow.data.resetAt, zone)}{" "}{t("Reviews, the plan and tests already made do not use it.")}</p>}
    <div className={"drop" + (over ? " over" : "")} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}><div className="N">{t("Drop a file here")}</div><div className="small" style={{ marginTop: 4 }}>{t("PDF, Word, PowerPoint, Excel, CSV, text, Markdown, PNG or JPEG, up to {mb} MB and {pages} pages.", { mb: UPLOAD.mb, pages: UPLOAD.pages })}</div>
      <label className="lk pick" style={{ marginTop: 8 }}>{t("Choose a file")}<input type="file" className="sr" accept={UPLOAD.accept} onChange={e => setFile(e.target.files[0] || null)} /></label>
      {file && <p className="num" style={{ marginTop: 6 }}>{file.name} · {t("{size} MB", { size: (file.size / 1048576).toFixed(1) })}</p>}
      {tooBig(file) && <Fail m={tooBig(file)} />}
      {/\.pdf$/i.test(file?.name || "") && <label className="small" style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 44 }}><input type="checkbox" checked={formulas} onChange={e => setFormulas(e.target.checked)} />{t("Read every page with the model (uses more of your allowance)")}</label>}
      <div className="tk-wrap" style={{ marginTop: 14 }}><Ticket disabled={!file || working || !!tooBig(file)} onClick={() => { const fd = new FormData(); fd.append("file", file); if (formulas) fd.append("every", "1"); send(fd); }}>{file ? t("Analyse 1 file") : t("Choose a file first")}</Ticket></div>
      <label htmlFor="u" className="fd" style={{ marginTop: 18, fontSize: ".9375rem" }}>{t("Or paste a YouTube link")}</label><input id="u" className="in" type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://" />
      <button type="button" className="lk" disabled={!url || working} onClick={() => { const fd = new FormData(); fd.append("url", url); send(fd); }} style={{ opacity: !url || working ? .5 : 1 }}>{t("Add video link")}</button></div></section>
    <section style={{ paddingTop: 12 }}><h2 className="lab acc">{t("Progress of your uploads")}</h2>
      <div className="rl" style={{ marginTop: 10 }} role="list" aria-label={t("Upload stages")}>{STAGE.map((n, i) => <div key={n} role="listitem" className="E" aria-current={i === stage ? "step" : undefined} style={{ fontSize: ".6875rem" }}><span className={i === stage ? "lb hl" : "lb"} style={i === stage ? { margin: 0 } : undefined}>{t(n)}{i < stage || stage === 3 ? " ✓" : ""}</span></div>)}</div>
      <div className={"upl" + (stage === 3 ? " done" : "")} style={{ "--p": stage < 0 ? 0 : (stage + 1) / STAGE.length }} aria-hidden="true"><i className="fill" /><i className="mk" /></div>
      <p className="small" role="status" style={{ marginTop: 8, minHeight: 24 }}>{stage < 0 ? t("Nothing is being processed.") : stage === 3 ? t("Ready to review.") : t("Now: {v1}.", { v1: t(STAGE[stage]).toLowerCase() })}{working && reading?.page && ` ${readingLine(reading)}`}{working && retry && ` ${retryLine(retry)}`}{stage === 3 && <Stamp tone="acc" aria-hidden="true">{t("Ready")}</Stamp>}</p>
      {err && <Fail m={err} />}{info && <p className="small" role="status">{info}</p>}
      <div style={{ marginTop: 10 }}>{decks.loading ? <Load>{t("Loading…")}</Load> : decks.error ? <Fail m={decks.error} /> : !decks.data.length ? <p className="small">{t("Nothing here yet. Add a file or a link on the left.")}</p> :
        decks.data.map(d => { const state = deckState(d), ready = state === "ready" || state === "gaps", failed = d.status === "failed", waiting = d.status === "choose", paused = d.status === "paused", due = paused && (!d.pausedUntil || new Date(d.pausedUntil) <= new Date());
          return (<div key={d._id} className="mrow"><div style={{ minWidth: 0 }}><div className="N">{d.title}</div>
            <div className="small">{ready ? `${tn(d.cards?.length || 0, "{n} card", "{n} cards")}, ${tn(d.mcqs?.length || 0, "{n} question", "{n} questions")}` : failed ? failureLine(d.failure) : paused ? `${t(PAUSED_LINE)} ${due ? t("The reset has passed; it will start again shortly.") : nextTryLine(d.pausedUntil, zone)}` : waiting ? t("Waiting for your choice") : state === "attention" ? t(NOTHING_READ) : `${t("Being prepared")}. ${workingLine(d, clock)}`}</div>
            {paused && d.pausedModels?.length > 0 && <div className="small">{t("Gemini's quota for today is used up for {models}.", { models: list(d.pausedModels) })}</div>}
            {failed && attemptLine(d.failure?.last) && <div className="small">{attemptLine(d.failure.last)}</div>}
            {coverageLine(d.coverage) && <div className="small">{coverageLine(d.coverage)}</div>}{routesLine(d.coverage) && <div className="small">{routesLine(d.coverage)}</div>}{progressLine(d.progress) && <div className="small">{progressLine(d.progress)}</div>}{groupLines(d.progress, d.coverage?.unit).map(l => <div key={l} className="small">{l}</div>)}
            {d.solver?.dropped > 0 && <div className="small">{tn(d.solver.dropped, "{n} question was removed after a second check disagreed with the answer.", "{n} questions were removed after a second check disagreed with the answer.")}</div>}
            {waiting && d.chapters?.length > 0 && <Chapters deck={d} onSent={() => { setErr(""); setStage(0); setTick(x => x + 1); }} onError={setErr} />}
            {(failed && (d.ext || d.failure?.cause === "service") || due) && <button type="button" className="lk" onClick={async () => { try { await api(`/decks/${d._id}/retry`, { method: "POST", json: {} }); setErr(""); setStage(0); setTick(x => x + 1); } catch (x) { setErr(x.message); } }}>{t("Try again")}</button>}{state === "gaps" && d.coverage?.routes?.failed > 0 && gapsFor !== d._id && <button type="button" className="lk" onClick={() => setGapsFor(d._id)}>{t("Read the pages that failed again")}</button>}{gapsFor === d._id && <Gaps deck={d} onCancel={() => setGapsFor(null)} onError={setErr} onSent={() => { setErr(""); setGapsFor(null); setStage(0); setTick(x => x + 1); }} />}{state === "gaps" && !(d.coverage?.routes?.failed > 0) && d.progress?.error && d.progress.done < d.progress.of && <button type="button" className="lk" onClick={async () => { try { await api(`/decks/${d._id}/retry`, { method: "POST", json: {} }); setErr(""); setStage(0); setTick(x => x + 1); } catch (x) { setErr(x.message); } }}>{t("Write the remaining parts")}</button>}{" "}
            <button type="button" className="lk" onClick={() => setDel(d)}>{t("Delete uploaded file")}</button></div>
            <Flag tone={state === "ready" ? "teal" : state === "attention" ? "err" : "amber"}>{t(STATE_FLAG[state])}</Flag></div>); })}</div></section></div>
    <Dialog open={!!del} title={t("Delete this uploaded file?")} confirm={t("Delete uploaded file")} cancel={t("Keep file")} danger busy={busy} onConfirm={remove} onCancel={() => setDel(null)}>
      <p>{t("This removes {title}, the {cards} and {questions} made from it, and the answers you gave to them. This cannot be undone.", { title: del?.title, cards: tn(del?.cards?.length || 0, "{n} card", "{n} cards"), questions: tn(del?.mcqs?.length || 0, "{n} question", "{n} questions") })}</p></Dialog></>);
}

/* ---------- Learn ---------- */
const secId = (d, n) => `sec-${d._id}-${n}`;
function Learn() {
  const s = useAsync(() => api("/decks"), []), [i, setI] = useState(0), [guess, setGuess] = useState({});
  const [opened, setOpened] = useState({}); // section id -> open, once the learner has chosen; the first section of each material starts open
  const jump = id => { // a link in the map: open the section, scroll to it, flash it, and put focus on its heading button
    setOpened(o => ({ ...o, [id]: true }));
    requestAnimationFrame(() => { const el = document.getElementById(id); if (!el) return; el.scrollIntoView({ block: "start", behavior: isStill() ? "auto" : "smooth" }); el.querySelector("button")?.focus({ preventScroll: true }); flash(el.querySelector(".sec-h")); });
  };
  if (s.loading) return <Load>{t("Loading topics…")}</Load>; if (s.error) return <Failed title={t("Learn")} s={s} />;
  const ready = s.data.filter(d => d.status === "ready");
  if (!ready.length) return (<><Title m={44} x={96}>{t("Learn")}</Title><div style={{ marginTop: 24 }}><Empty title={t("No topics yet.")} text={t("Add study material and the topics found in it appear here.")} actions={<Ticket href="#app/materials">{t("Add study material")}</Ticket>} /></div></>);
  const d = ready[Math.min(i, ready.length - 1)], mine = guess[d._id] ?? localStorage.getItem("ff.guess." + d._id) ?? "";
  return (<div className="learn"><section><Title m={44} x={52}>{t("Learn")}</Title>
    <nav className="topics" aria-label={t("Your materials")}>{ready.map((x, n) => <button type="button" key={x._id} aria-current={x._id === d._id} onClick={() => setI(n)}><span>{x.title}</span></button>)}</nav></section>
    <section style={{ paddingTop: 24 }}><h2 className="N" style={{ fontSize: "2.125rem", letterSpacing: ".04em" }}>{d.title}</h2>
      {d.prequestions?.length > 0 && <div style={{ marginTop: 16 }}><h2 className="lab acc">{t("Before you read")}</h2><p className="small">{t("Optional. Think about these, then read on.")}</p><ol>{d.prequestions.map((p, n) => <li key={n}><Md inline>{p}</Md></li>)}</ol></div>}
      <div className="rule acc" style={{ marginTop: 14, paddingTop: 8 }}><h3 className="lab acc" style={{ fontSize: "1.125rem" }}>{t("Predict first")}</h3>
        <label htmlFor="p" className="fd">{t("Before you read the summary: what do you expect this material to say about {title}?", { title: d.title })}</label>
        <input id="p" className="in" value={mine} onChange={e => { setGuess({ ...guess, [d._id]: e.target.value }); try { localStorage.setItem("ff.guess." + d._id, e.target.value.slice(0, 300)); } catch { /* optional */ } }} placeholder={t("Your guess, in a few words")} maxLength={300} />
        <div className="help" style={{ marginTop: 4 }}>{t("Optional. The summary appears either way. Your guess stays on this device.")}</div></div>
      {d.summary && <div className="sub" style={{ marginTop: 18, maxWidth: "none" }}><Md>{d.summary}</Md></div>}
      {(d.outline || []).length > 0 && <div style={{ marginTop: 14 }}>{d.outline.map((o, n) => { const id = secId(d, n), open = id in opened ? opened[id] : n === 0, pts = cleanPoints(o.points);
        return (<section key={d._id + n} id={id} className="sec" data-open={open}><h3 className="sec-h"><button type="button" aria-expanded={open} aria-controls={id + "-b"} onClick={() => setOpened({ ...opened, [id]: !open })}><Md inline>{o.heading}</Md></button></h3>
          <div className="sec-b" id={id + "-b"}><div className="sec-i">{pts.length > 0 && <ul className="kp">{pts.map((p, k) => <li key={k} style={{ "--i": Math.min(k, 7) }}><Md inline>{p}</Md></li>)}</ul>}</div></div></section>); })}</div>}
      <div className="tk-wrap" style={{ marginTop: 22 }}><Ticket href="#app/practice">{t("Practise these topics")}</Ticket></div></section>
    <aside style={{ paddingTop: 34 }}><h2 className="lab acc" style={{ fontSize: "1.125rem" }}>{t("Map of this material")}</h2>
      {(d.outline || []).length > 0 && <ul className="map" aria-label={t("Sections of {title}", { title: d.title })}>{d.outline.map((o, n) => <li key={n}><a href="#app/learn" onClick={e => { e.preventDefault(); jump(secId(d, n)); }}>{o.heading}</a></li>)}</ul>}
      {d.tree?.length > 0 && <nav aria-label={t("Mind map of {title}", { title: d.title })} style={{ marginTop: 18 }}><Tree nodes={d.tree} label={n => <Md inline>{n.title}</Md>} /></nav>}</aside></div>);
}

/* ---------- Progress ---------- */
const pc = (c, n) => `${Math.round(c / n * 100)}%`;
// Columns run from the oldest week that holds an answer (at least four columns) to the last seven days, so the table has no run of empty weeks.
function Progress() {
  const s = useAsync(() => Promise.all([api("/progress"), api("/calibration"), api("/confidence"), api("/analysis"), api("/mistakes").catch(() => [])]), []);
  if (s.loading) return <Load>{t("Loading evidence…")}</Load>; if (s.error) return <Failed title={t("Progress")} s={s} />;
  const [rows, cal, conf, analysis, mistakes] = s.data;
  if (!rows.length) return (<><Title m={44} x={84}>{t("Progress")}</Title><div style={{ marginTop: 24 }}><Empty title={t("No practice evidence yet.")} text={t("Finish a session or a mock test and your results appear here, by topic.")} actions={<Ticket href="#app/practice">{t("Go to Practice")}</Ticket>} /></div><Heatmap analysis={analysis} /></>);
  const all = rows.reduce((a, r) => ({ c: a.c + r.correct, t: a.t + r.total, e: a.e + r.confidentWrong }), { c: 0, t: 0, e: 0 }), first = workFirst(rows);
  const top = cal?.[2], sure = top && top.n >= 5 ? Math.round(top.right / top.n * 100) : null;
  return (<div className="cols" style={{ "--a": "7fr", "--b": "5fr" }}><section><Title m={44} x={84}>{t("Progress")}</Title>
    <p className="N" style={{ fontSize: "1.375rem", letterSpacing: ".06em", marginTop: 10 }}>{[tn(all.t, "{n} answer", "{n} answers"), t("{share} correct", { share: all.t ? pc(all.c, all.t) : "–" }), tn(all.e, "{n} confident error", "{n} confident errors")].join(" · ")}</p>
    <Heatmap analysis={analysis} />
    {mistakes.length > 0 && <><h2 className="lab acc" style={{ marginTop: 30 }}>{t("Your mistake tags")}</h2><ul className="rule">{mistakes.map(m => <li key={m.topic}><strong>{m.topic}</strong>: {mistakeLine(m.mistakes)}</li>)}</ul></>}
    <p className="tiny" style={{ marginTop: 10 }}>{t("A topic is secure only after correct, independent answers on a later day.")}</p></section>
    <aside style={{ paddingTop: 36 }}>{first.length > 0 && <><h2 className="lab acc">{t("Work on these first")}</h2><ol className="work rule" style={{ marginTop: 6 }}>{first.map((r, i) => <li key={r.topic}><div className="N">{i + 1}&nbsp; {r.topic}</div><div>{t("{share} right in {answers}", { share: pc(r.correct, r.total), answers: tn(r.total, "{n} answer", "{n} answers") })}{r.confidentWrong ? `; ${tn(r.confidentWrong, "{n} confident error", "{n} confident errors")}` : ""}.</div></li>)}</ol></>}
      <h2 className="lab acc" style={{ marginTop: 30 }}>{t("Certainty and accuracy")}</h2>
      <div className="cal">{(cal || []).map(c => <div key={c.level}><Ring pct={c.n ? Math.round(c.right / c.n * 100) : 0}><div className="N">{c.n ? <Count n={Math.round(c.right / c.n * 100)} format={v => Math.round(v) + "%"} /> : "–"}</div></Ring><div className="small">{[t("Guessing"), t("Fairly sure"), t("Certain")][c.level - 1]}</div><div className="tiny">{c.n ? t("{right} of {n}", { right: c.right, n: c.n }) : t("no answers")}</div></div>)}</div>
      <p className="small" style={{ marginTop: 10 }}>{sure == null ? t("Five or more answers at the “Certain” level are needed before this can be read fairly.") : sure >= 80 ? t("When you say “Certain”, you are right {sure}% of the time. That matches what “Certain” should mean.", { sure: sure }) : t("When you say “Certain”, you are right {sure}% of the time. “Certain” should mean more than four in five, so slow down on answers that only feel sure.", { sure: sure })}{" "}{t("These figures are calculated from your own answers.")}</p>
      {conf?.stated > 0 && <p className="small" style={{ marginTop: 10 }} data-confidence>{confidenceLine(conf)}</p>}</aside></div>);
}

/* ---------- Rooms ---------- */
// The room's shared timer and its messages. Messages are passed on by the server and kept nowhere.
function RoomTalk({ st }) {
  const [text, setText] = useState(""), [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!st.endsAt) return; const t = setInterval(() => setNow(Date.now()), 1000); setNow(Date.now()); return () => clearInterval(t); }, [st.endsAt]);
  const left = Math.max(0, Math.round(((st.endsAt || 0) - now) / 1000)), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (<div style={{ marginTop: 24, maxWidth: 620 }}><h2 className="lab acc">{t("Shared timer")}</h2>
    <div className="row" style={{ marginTop: 6 }}>{left > 0 ? <><span className="N" role="timer" style={{ fontSize: "2rem" }}>{clock}</span><button type="button" className="lk" onClick={() => setTimer(0)}>{t("Stop timer")}</button></>
      : [25, 50].map(m => <button type="button" className="lk" key={m} onClick={() => setTimer(m)}>{t("Start {m} minutes", { m: m })}</button>)}</div>
    <h2 className="lab acc" style={{ marginTop: 18 }}>{t("Messages")}</h2>
    <ul className="rule" aria-live="polite" style={{ marginTop: 4 }}>{(st.messages || []).map((m, i) => <li key={i}><strong>{m.k === myKey() ? t("{name} (you)", { name: m.name }) : m.name}:</strong> {m.text}</li>)}</ul>
    <form className="field" onSubmit={e => { e.preventDefault(); if (text.trim()) { say(text); setText(""); } }}><label className="fd" htmlFor="rm">{t("Message to the room")}</label>
      <input id="rm" className="in" value={text} maxLength={200} onChange={e => setText(e.target.value)} autoComplete="off" /><button type="submit" className="lk" disabled={!text.trim()}>{t("Send")}</button></form>
    <p className="small" role="status">{st.limited ? t("Too many at once. Wait a few seconds and try again.") : t("Messages are not stored. Everyone in the room can read them.")}</p></div>);
}
function Rooms() {
  const [code, setCode] = useState(""), [label, setLabel] = useState(""), [st, setSt] = useState({ room: null, members: [], connected: false }), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false);
  useEffect(() => { resumeRoom(); return watchRoom(setSt); }, []);
  const run = async f => { setErr(""); setBusy(true); try { await f(); } catch (x) { setErr(x.message); } setBusy(false); };
  const go = e => { e.preventDefault(); if (!validRoom(code)) return setErr(t("Enter the 10-character room code, using letters and numbers.")); run(async () => { await joinRoom(code); setCode(""); }); };
  const make = e => { e.preventDefault(); run(async () => { await createRoom(label.trim()); setLabel(""); }); };
  const copy = async () => { try { await navigator.clipboard.writeText(st.room); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); } };
  const Make = <form onSubmit={make} noValidate style={{ maxWidth: 420 }}><h2 className="lab acc">{t("Make a room")}</h2><label htmlFor="rl" className="fd" style={{ marginTop: 6 }}>{t("Room label (optional)")}</label>
    <input id="rl" className="in" value={label} maxLength={40} onChange={e => setLabel(e.target.value)} autoComplete="off" aria-describedby="rlh" /><p id="rlh" className="help" style={{ marginTop: 6 }}>{t("A code is made for the room. Share it only with people you want to study with. The label is only a name; it is not the code.")}</p>
    <div className="tk-wrap" style={{ marginTop: 20 }}><Ticket type="submit" disabled={busy}>{t("Make room")}</Ticket></div></form>;
  const Join = <form onSubmit={go} noValidate style={{ maxWidth: 420, marginTop: 34 }}><h2 className="lab acc">{st.room ? t("Join another room") : t("Join a room")}</h2><label htmlFor="r" className="fd" style={{ marginTop: 6 }}>{t("Room code")}</label>
    <input id="r" className="in" value={code} onChange={e => setCode(e.target.value)} autoComplete="off" aria-describedby="rh" /><p id="rh" className="help" style={{ marginTop: 6 }}>{t("Enter the code a friend shared with you. Only people who have the code can join.")}</p>
    {err && <div style={{ marginTop: 10 }}><Fail m={err} /></div>}<div className="tk-wrap" style={{ marginTop: 20 }}><Ticket type="submit" disabled={busy}>{t("Join room")}</Ticket></div></form>;
  return (<div className="cols" style={{ "--a": "6fr", "--b": "5fr" }}><section><Title m={44} x={110}>{t("Rooms")}</Title>
    {st.room ? <><div className="lab acc" style={{ fontSize: "1.5rem", marginTop: 14 }}>{t("Room:")}{" "}{st.name || st.room} <span className="small" style={{ textTransform: "none", letterSpacing: 0, fontFamily: "Source Sans 3,sans-serif", fontWeight: 400 }}>{st.connected ? t("Connected.") : t("Reconnecting…")}</span></div>
      <p className="small" style={{ marginTop: 6 }}>{t("Room code:")} <strong className="N">{st.room}</strong></p>
      <ul className="rule" style={{ marginTop: 4, maxWidth: 620 }}>{st.members.map((m, i) => <li key={i} className="member"><span className="N">{m.k === myKey() ? t("{name} (you)", { name: m.name }) : m.name}</span><span className="N">{m.total ? t("{right} of {n}", { right: m.done, n: m.total }) : t("Not in a session")}</span></li>)}</ul>
      <p role="status" className="small" style={{ marginTop: 10, maxWidth: 560 }}>{st.members.length === 1 ? t("Only you are here so far. Share the room code with a friend. ") : ""}{t("Members are listed alphabetically, never ranked. Your name, your count and anything you write here are shared, never your answers. Leave at any time.")}</p><RoomTalk st={st} />
      <div className="row" style={{ marginTop: 12 }}><a className="lk" href="#app/session">{t("Start a session")}</a><button type="button" className="lk" onClick={copy}>{copied ? t("Room code copied") : t("Copy room code")}</button></div></>
      : <p className="sub" style={{ marginTop: 16, maxWidth: 480 }}>{t("Study alongside friends. Everyone in a room sees how many items the others have finished, a shared timer and short messages.")}</p>}</section>
    <section style={{ paddingTop: 34 }}>{Make}{Join}{st.room && <div style={{ marginTop: 18 }}><button type="button" className="lk" onClick={leaveRoom}>{t("Leave room")}</button></div>}</section></div>);
}

/* ---------- Settings and Help ---------- */
function Settings({ onGone }) {
  const u = session.user(), [lang, setLang] = useState(u?.language || LANGS[0]), [exam, setExam] = useState(u?.exam || EXAMS[1]), [date, setDate] = useState(String(u?.examDate || "").slice(0, 10)), [msg, setMsg] = useState(""), [err, setErr] = useState(""), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [pw, setPw] = useState(""), [pwErr, setPwErr] = useState("");
  const [text, setText] = useState(localStorage.getItem("ff.text") || ""), [motion, setMotion] = useState(localStorage.getItem("ff.motion") || ""), [evening, setEvening] = useState(localStorage.getItem("ff.evening") || "auto");
  const pref = (k, v, set, e) => { set(v); if (k === "ff.text" || k === "ff.motion") document.documentElement.dataset[k.slice(3)] = v; setPref(k, v, e); };
  useEffect(() => { const f = () => setEvening(localStorage.getItem("ff.evening") || "auto"); addEventListener("ff-prefs", f); return () => removeEventListener("ff-prefs", f); }, []); // the header's toggle changes it too
  async function patch(json, ok) { setErr(""); setMsg(""); try { const d = await api("/me", { method: "PATCH", json }); session.set(d.user); setMsg(typeof ok === "function" ? ok(d) : ok); return true; } catch (e) { setErr(e.message); return false; } }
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
function Help() {
  const Row = ({ a, b }) => <li className="member" style={{ alignItems: "baseline" }}><span className="N" style={{ fontSize: "1.5rem" }}>{a}</span><span style={{ textAlign: "right" }}>{b}</span></li>;
  return (<div className="cols" style={{ "--a": "5fr", "--b": "6fr", "--gap": "80px" }}><section><Title m={44} x={96}>{t("Help")}</Title></section><section className="stack" style={{ "--g": "26px", paddingTop: 8 }}>
    <div><h2 className="lab acc">{t("What each page is for")}</h2><ul className="rule"><Row a={t("Today")} b={t("The next session, and why")} /><Row a={t("Plan")} b={t("Your timetable up to the exam")} /><Row a={t("Progress")} b={t("Evidence by topic, and how well your certainty matches your answers")} /><Row a={t("Materials")} b={t("Your uploads, and what was made from them")} /><Row a={t("Practice")} b={t("Due cards, mixed practice, mock test")} /></ul></div>
    <div><h2 className="lab acc">{t("Keys")}</h2><p>{t("Keys 1, 2 and 3 choose how sure you are. Escape closes a dialog. Your session is saved on this device after every item, and you can leave with “Save and exit session”.")}</p></div>
    <div><h2 className="lab acc">{t("Your files")}</h2><p>{t("Uploaded files are kept in the storage the server is set up with. Delete a file in Materials and what was made from it is removed too.")}</p></div></section></div>);
}

export default function Shell({ onSignOut }) {
  const [r, setR] = useState(parse()), [over, setOver] = useState(null), at = useRef(r);
  // A change of address moves between pages with a forward or back movement (see nav.js); the browser's own scroll restoring is replaced by nav.js, which knows when the new page is in place.
  useEffect(() => { if (!location.hash.startsWith("#app")) history.replaceState(null, "", "#app/today"); stamp(); manualScroll(true); at.current = parse(); setR(at.current);
    const h = () => { if (!location.hash.startsWith("#app")) return; const to = parse(), from = at.current; at.current = to; pageChanged(from, to, () => setR(to)); };
    addEventListener("hashchange", h); return () => { removeEventListener("hashchange", h); manualScroll(false); }; }, []);
  useEffect(() => { document.documentElement.dataset.text = localStorage.getItem("ff.text") || ""; document.documentElement.dataset.motion = localStorage.getItem("ff.motion") || ""; }, []);
  useEffect(() => { document.title = `${t(TITLES[r] || "Today")} · FocusFlow`; }, [r]);
  const V = { today: Today, length: Length, learn: Learn, practice: Practice, plan: Plan, materials: Materials, progress: Progress, rooms: Rooms, settings: Settings, help: Help, session: Session, test: Test }[r] || Today;
  const ground = over || GROUND_OF[r] || "cream";
  return <GroundCtx.Provider value={setOver}><Frame route={r} ground={ground} onSignOut={onSignOut}><V key={r} /></Frame></GroundCtx.Provider>;
}
