import { useState } from "react"; import { api, session } from "../lib/api.js"; import { list, said, t, tn } from "../lib/i18n.js"; import { useAsync, useGround } from "../lib/hooks.js"; import { useNow, viewNow } from "../lib/now.js";
import { dayLetter, dayName, daysBetween, examFlag, longDay, weekdayWord } from "../lib/dates.js"; import { fmt, signed, whyToday } from "../lib/session.js"; import { verdict } from "../lib/planform.js"; import { Count, Flag, Ticket } from "../ui/ui.jsx"; import { Empty, Failed, KIND, Load, Title } from "../ui/shellkit.jsx";
import { Fail } from "../ui/parts.jsx"; import { Chip, Go, Rail, Screen, Stats } from "../ui/screen.jsx"; import StateCard from "../ui/StateCard.jsx"; import { LookBack, SmallStep } from "../ui/EndOfDay.jsx"; import { isOn } from "../lib/methods.js"; import { clearSavedSession, savedSession } from "./Session.jsx";
import DatePicker from "../ui/DatePicker.jsx"; import { tz } from "../landing/Landing.jsx";

const TEN = "#app/session?new=1&only=short";
// Monday to Sunday as it went: done, rest, today, or still to come. The sentence is made from the same counts.
function Week({ w }) {
  const words = d => (d.state === "done" ? t("Done") : d.state === "rest" ? t("Rest") : d.isToday ? t("Today") : d.state === "next" ? t("Next") : null);
  return (<section className="wkx box" aria-labelledby="wkx-h"><h2 className="lab acc" id="wkx-h">{t("This week")}</h2><p>{w.studyDays ? tn(w.studyDays, "{n} study day done.", "{n} study days done.") : t("No study day finished yet this week.")}{w.restDays > 0 && ` ${t("1 rest day taken.")}`}</p>
    <ol>{w.days.map(d => <li key={d.date} data-state={d.state} aria-current={d.isToday ? "date" : undefined}><span className="wkx-d"><span className="wide">{dayName(d.date)}</span><span className="slim" aria-hidden="true">{dayLetter(d.date)}</span></span><span>{words(d) || <><span aria-hidden="true">–</span><span className="sr">{t("Nothing finished")}</span></>}</span></li>)}</ol></section>);
}
const Short = () => (<section className="short"><div><h2 className="lab acc">{t("Short on time?")}</h2><p>{t("The ten-minute day: mistakes that are due first, then due cards, then one mixed question.")}</p></div><Go tone="amber" href={TEN}>{t("Ten-minute day")}</Go></section>);
const Coming = ({ next, today, plan, children }) => (<section className="box"><h2 className="lab acc">{next ? daysBetween(today, next.date) === 1 ? t("Tomorrow, about {n} min", { n: next.minutes }) : t("{day}, about {n} min", { day: weekdayWord(next.date), n: next.minutes }) : t("Next")}</h2>
  {next ? <ul className="tasks">{next.tasks.map((x, i) => <li key={i}><b>{said(x.topic)}</b> <span>{said(x.reason) || (KIND[x.kind] ? t(KIND[x.kind]) : "")}</span></li>)}</ul> : <p>{plan ? t("No later day with a session is planned.") : t("Your timetable appears here once it is built.")} <a className="lk" href="#app/plan">{t("Open the plan")}</a></p>}{children}</section>);
// Every task of today's plan is finished.
function Done({ w, onSaved, day, next, today, plan, opens }) {
  const [shut, setShut] = useState(() => { try { return localStorage.getItem("ff.closed") === today; } catch { return false; } }), now = w?.days.find(d => d.isToday), quiz = w?.lastQuiz;
  const close = () => { try { localStorage.setItem("ff.closed", today); } catch { /* shown until the page is left */ } setShut(true); };
  return (<Screen ground="teal" title={t("Done")} method={isOn("lookBack") || isOn("smallStep") ? "done" : undefined} chips={<Chip tone="amber">{t("Study day complete")}</Chip>} note={t("The next study day opens at {rolloverAt}.", { rolloverAt: opens })}>
    <Stats items={[{ value: t("{n} of {total}", { n: day.tasks.length, total: day.tasks.length }), label: t("tasks finished") }, ...(now ? [{ value: now.minutes, label: t("minutes studied, goal {goal}", { goal: w.goalMinutes }) }] : []), ...(quiz ? [{ value: signed(quiz.marks), label: t("marks on the last quiz, of {n}", { n: fmt(quiz.possible) }) }] : [])]} />
    {w && <Week w={w} />}{w && isOn("smallStep") && <SmallStep key={w.step?.id} step={w.step} onSaved={onSaved} />}{w && isOn("lookBack") && <LookBack saved={w.lookBack} />}<Coming next={next} today={today} plan={plan}>{shut ? <p role="status"><b>{t("Closed for today.")}</b></p> : <div className="row"><Go tone="amber" onClick={close}>{t("Close for today")}</Go><Go href={TEN}>{t("Ten more minutes today")}</Go></div>}</Coming></Screen>);
}
// The exam date has passed. The next date is saved through the same route as in Settings; the server then rebuilds the plan from it.
export async function saveExamDate(examDate) {
  if (!examDate) throw new Error(t("Choose your exam date."));
  const d = await api("/me", { method: "PATCH", json: { examDate, timezone: tz() } }); session.set(d.user);
}
// Only what the learner's own cards and answers show. A figure with nothing behind it is left out, not shown as nought.
const SIDE = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,300px),1fr))", gap: 34 };
export function Figures({ due, weak = [] }) {
  if (!(due > 0) && !weak.length) return null;
  return (<div style={SIDE}>{due > 0 && <Stats items={[{ value: due, label: tn(due, "card due today", "cards due today") }]} />}
    {weak.length > 0 && <section className="box"><h2 className="lab acc">{t("Topics to work on first")}</h2><ul className="tasks">{weak.map(w => <li key={w.id}><b>{said(w.topic)}</b> <span>{t("{v1}% right so far.", { v1: Math.round(w.accuracy * 100) })}</span></li>)}</ul></section>}</div>);
}
function Passed({ u, min }) {
  const [date, setDate] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const s = useAsync(async () => { const [now, found] = await Promise.all([api(`/session?minutes=${min}&mode=recall`), api("/analysis")]); return { due: now.dueCount, weak: found.weak }; }, [min]);
  async function save(e) {
    e.preventDefault(); if (busy) return; setErr(""); setBusy(true);
    try { await saveExamDate(date); document.getElementById("main")?.focus(); dispatchEvent(new Event("ff-language")); } // App draws every part again, so the days left in the header change with the page
    catch (x) { setErr(x.message); setBusy(false); }
  }
  return (<Screen ground="amber" title={t("Exam date passed")}><p className="sub">{t("The exam date you set was {v1}. Set the next one here and the plan will be worked backwards from it.", { v1: longDay(String(u.examDate).slice(0, 10)) })}</p>
    <div style={SIDE}>
      <form className="box" onSubmit={save} noValidate><h2 className="lab acc">{t("Your exam")}</h2><div className="field"><label className="fd" htmlFor="nd">{t("Exam date")}</label><DatePicker id="nd" value={date} onChange={setDate} /></div>
        <div className="row"><Go tone="amber" type="submit" busy={busy}>{t("Save")}</Go></div>{err && <Fail m={err} />}</form>
      <section className="box"><h2 className="lab acc">{t("Review due cards")}</h2><p>{t("Cards due today only. Nothing is marked as missed.")}</p><div className="row"><Go href={`#app/session?new=1&minutes=${min}&mode=recall`}>{t("Keep revising")}</Go></div></section></div>
    {s.loading ? <p role="status">{t("Loading…")}</p> : s.error ? <Fail m={s.error} retry={s.retry} /> : <Figures {...s.data} />}
    <div className="row"><a className="lk" href="#app/progress">{t("Progress")}</a><a className="lk" href="#app/notebook">{t("Mistake notebook")}</a></div></Screen>);
}
export default function Today() {
  // What shows is a pure function of the exam date, the time now, the learner's time zone, rollover hour and stop time (shared/studyday.js).
  const u = session.user(), v = viewNow(u, useNow()), days = v.daysToExam, eve = v.mode === "eve", over = v.mode === "passed", late = v.mode === "late";
  const [min] = useState(+localStorage.getItem("ff.minutes") || 25), mode = localStorage.getItem("ff.mode") === "recall" ? "recall" : "both", sv = savedSession(), when = localStorage.getItem("ff.when");
  useGround(eve || late ? "teal" : "cream");
  const [tick, setTick] = useState(0), [err, setErr] = useState(""), week = useAsync(() => (v.mode === "normal" ? api("/me/week") : Promise.resolve(null)), [v.studyDate, v.mode, tick]);
  // /today comes first: it re-plans a plan made before today, so a missed day changes nothing the learner has to see. Fetched again when the study day or the view changes.
  const s = useAsync(async () => { if (late || over || v.mode === "examday") return null; const now = await api("/today"); return [...await Promise.all([api(`/session?minutes=${eve ? 25 : min}&mode=${eve ? "recall" : mode}${eve ? "&only=returning" : ""}`), api("/plan")]), now]; }, [eve, min, mode, v.mode, v.studyDate, tick]);
  if (late) return (<StateCard as="h1" art="late" flag={examFlag(v.daysToExam) && <Flag tone="amber">{examFlag(v.daysToExam)}</Flag>} title={t("It is late. Stop and sleep.")}
    text={t("No new tasks are shown between {stopAt} and {rolloverAt}. The next study day opens at {rolloverAt}.", { stopAt: v.stopAt, rolloverAt: v.rolloverAt })} action={<Ticket href="#app/settings">{t("Open Settings")}</Ticket>}>
    <p>{t("The stop time and the start of the study day are set in Settings.")}</p></StateCard>);
  if (!over && v.mode !== "examday") { if (s.loading || (!s.data && !s.error)) return <Load>{t("Loading today’s session…")}</Load>; if (s.error) return <Failed title={t("Today")} s={s} />; }
  const [{ recall, mixed, minutes, dueCount, returning }, plan, now] = s.data || [{ recall: [], mixed: [] }, null, {}], today = v.studyDate, total = recall.length + mixed.length;
  const dayPlan = now.day || plan?.days?.find(d => d.date === today), planned = now.source === "planner" && dayPlan?.tasks?.length ? dayPlan : null, next = plan?.days?.find(d => d.date > today && !d.rest && d.tasks?.length);
  if (over) return <Passed u={u} min={min} />;
  if (v.mode === "examday") return (<Screen ground="teal" title={t("Exam day")} chips={u.exam && u.exam !== "Other" && <Chip>{t(u.exam)}</Chip>} rail={<Rail />}>
    <StateCard art="passed" title={t("Admit card, pens, route to the centre")} text={t("No session is planned for today. Take what you need to the centre and arrive early.")} action={<Ticket href="#app/notebook">{t("Open the notebook")}</Ticket>} /></Screen>);
  if (eve) { const m = Math.max(1, Math.round(recall.length * .8));
    return (<div className="cols" style={{ "--a": "6fr", "--b": "5fr", "--gap": "80px" }}><section><Flag tone="amber">{t("Exam tomorrow")}</Flag><Title m={40} x={76} style={{ marginTop: 14, lineHeight: .92 }}>{t("Tonight is for calm")}</Title>
      <p className="sub" style={{ marginTop: 16, maxWidth: 440 }}>{t("No new material tonight. The evening is for a light review and for rest.")}</p></section>
      <section style={{ paddingTop: 24 }}><div className="rule">
        {v.timeline.map(x => { const [head, text] = { review: [recall.length ? t("Light review, {n} min", { n: m }) : t("Light review, none"), recall.length ? t("Only the answers you were sure about and got wrong") : t("No answer is waiting to be rechecked, so there is nothing to review")], prepare: [t("Prepare, 5 min"), t("Admit card, pens, route to the centre")], stop: [t("Stop"), t("Put the books away for the night")] }[x.key];
          return <div key={x.key} className="eve-row" data-state={x.state} aria-current={x.state === "now" ? "time" : undefined}><div className="N big">{x.at}</div><div><div className="N t">{head} <span className="E">{{ past: t("Past"), now: t("Now"), next: t("Next") }[x.state]}</span></div><div style={{ fontSize: "1rem" }}>{text}</div></div></div>; })}</div>
        {recall.length > 0 && <div className="tk-wrap" style={{ marginTop: 24 }}><Ticket href="#app/session?mode=recall&minutes=25&only=returning">{t("Begin light review")}</Ticket></div>}</section></div>); }
  const w = week.data; if (dayPlan?.status === "done" && dayPlan.tasks?.length) return <Done w={w} onSaved={() => setTick(tick + 1)} day={dayPlan} next={next} today={today} plan={plan} opens={v.rolloverAt} />;
  const topics = [...new Set((planned ? planned.tasks : [...recall, ...mixed]).map(x => x.topic))].slice(0, 3), title = topics.length ? list(topics.map(said)) : t("Today’s practice");
  const reason = whyToday({ returning, dueCount, mixed: mixed.length, mode }), planReason = said(dayPlan?.tasks?.[0]?.reason);
  const finish = async () => { setErr(""); try { await api("/plan/day", { method: "PATCH", json: { date: today, action: "complete" } }); setTick(tick + 1); } catch (e) { setErr(e.message); } };
  return (<Screen ground="amber" title={t("Today")} method="today" chips={examFlag(days) && <Chip>{examFlag(days)}</Chip>} note={longDay(today)}>
    {total || planned ? <>
      <section className="now"><div className="now-go"><Flag tone={sv ? "amber" : ""}>{sv ? t("In progress") : t("Start here")}</Flag>
        {sv ? <Ticket href="#app/session">{t("Continue session")}</Ticket> : total ? <Ticket href={`#app/session?minutes=${min}&mode=${mode}`}>{t("Begin session")}</Ticket> : <Ticket href="#app/plan">{t("Open the plan")}</Ticket>}
        <div className="row">{total > 0 && <a className="lk" href="#app/length">{t("Change length")}</a>}{sv && <a className="lk" href={`#app/session?new=1&minutes=${min}&mode=${mode}`} onClick={clearSavedSession}>{t("Start a new session instead")}</a>}</div>
        {when && <p>{t("You planned to study: {when}.", { when })}</p>}</div>
        {Number.isFinite(dueCount) && <Stats items={[{ value: dueCount, label: tn(dueCount, "card due today", "cards due today") }]} />}</section>
      <section className="today"><div className="sess"><div className="sess-main"><h2 className="lab">{t("Today’s tasks")}</h2><div className="big"><Count n={planned ? planned.minutes : minutes} /> {t("min")}</div>
        {planned ? <ul className="tasks">{planned.tasks.map((x, i) => <li key={i}><b>{said(x.topic)}</b> <span className="num">{t("{n} min · {kind}", { n: x.minutes, kind: t(KIND[x.kind] || x.kind) })}</span></li>)}</ul> : <p className="tp">{title}</p>}
        <p>{!total ? t("No cards for these topics yet. Study them from your own material, then mark the day complete in the plan.") : mode === "recall" ? tn(recall.length, "{n} card, review only", "{n} cards, review only") : t("{cards} and {questions}", { cards: tn(recall.length, "{n} card", "{n} cards"), questions: tn(mixed.length, "{n} mixed question", "{n} mixed questions") })}</p></div>
        <div className="sess-why"><strong>{t("Why today")}:</strong> {planned ? planReason : reason}{!planned && planReason && <p style={{ marginTop: 8 }}>{planReason}</p>}</div></div>
      {dayPlan?.tasks?.length > 0 && !dayPlan.rest && <button type="button" className="lk" style={{ marginTop: 12 }} onClick={finish}>{t("Mark today complete")}</button>}{err && <Fail m={err} />}
      {now.feasibility?.shortfallHours > 0 && <p style={{ marginTop: 14 }}><strong>{verdict(now.feasibility)}</strong> <a className="lk" href="#app/plan">{t("See what was left out")}</a></p>}</section></>
      : <Empty title={t("Nothing is due today.")} text={dueCount ? t("Choose a different length.") : t("Add study material and the first session is written from it.")} actions={<><Ticket href="#app/materials">{t("Add study material")}</Ticket><a className="lk" href="#app/length">{t("Change length")}</a></>} />}
    {w && <Week w={w} />}{total > 0 && <Short />}<Coming next={next} today={today} plan={plan} /></Screen>);
}
