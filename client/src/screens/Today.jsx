import { useState } from "react"; import { api, session } from "../lib/api.js"; import { list, said, t, tn } from "../lib/i18n.js"; import { useAsync, useGround } from "../lib/hooks.js"; import { useNow, viewNow } from "../lib/now.js";
import { dayLetter, dayName, daysBetween, examFlag, longDay, weekdayWord } from "../lib/dates.js"; import { fmt, signed, whyToday } from "../lib/session.js"; import { verdict } from "../lib/planform.js"; import { Count, Flag, Ticket } from "../ui/ui.jsx"; import { Empty, Failed, KIND, Load, Title } from "../ui/shellkit.jsx";
import { Fail } from "../ui/parts.jsx"; import { Chip, Go, Screen, Stats } from "../ui/screen.jsx"; import { LookBack, SmallStep } from "../ui/EndOfDay.jsx"; import { isOn } from "../lib/methods.js"; import { clearSavedSession, savedSession } from "./Session.jsx";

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
export default function Today() {
  // What shows is a pure function of the exam date, the time now, the learner's time zone, rollover hour and stop time (shared/studyday.js).
  const u = session.user(), v = viewNow(u, useNow()), days = v.daysToExam, eve = v.mode === "eve", over = v.mode === "passed", late = v.mode === "late";
  const [min] = useState(+localStorage.getItem("ff.minutes") || 25), mode = localStorage.getItem("ff.mode") === "recall" ? "recall" : "both", sv = savedSession(), when = localStorage.getItem("ff.when");
  useGround(eve || late || v.mode === "examday" ? "teal" : over ? "amber" : "cream");
  const [tick, setTick] = useState(0), [err, setErr] = useState(""), week = useAsync(() => (v.mode === "normal" ? api("/me/week") : Promise.resolve(null)), [v.studyDate, v.mode, tick]);
  // /today comes first: it re-plans a plan made before today, so a missed day changes nothing the learner has to see. Fetched again when the study day or the view changes.
  const s = useAsync(async () => { if (late || over || v.mode === "examday") return null; const now = await api("/today"); return [...await Promise.all([api(`/session?minutes=${eve ? 25 : min}&mode=${eve ? "recall" : mode}${eve ? "&only=returning" : ""}`), api("/plan")]), now]; }, [eve, min, mode, v.mode, v.studyDate, tick]);
  if (late) return (<div className="stack" style={{ maxWidth: 620 }}>{examFlag(v.daysToExam) && <Flag tone="amber">{examFlag(v.daysToExam)}</Flag>}<Title m={44} x={96} style={{ marginTop: 14 }}>{t("It is late. Stop and sleep.")}</Title>
    <p className="sub" style={{ marginTop: 16 }}>{t("No new tasks are shown between {stopAt} and {rolloverAt}. The next study day opens at {rolloverAt}.", { stopAt: v.stopAt, rolloverAt: v.rolloverAt })}</p>
    <p className="small" style={{ marginTop: 12 }}>{t("The stop time and the start of the study day are set in Settings.")}</p><div className="row" style={{ marginTop: 8 }}><a className="lk" href="#app/settings">{t("Open Settings")}</a></div></div>);
  if (!over && v.mode !== "examday") { if (s.loading) return <Load>{t("Loading today’s session…")}</Load>; if (s.error) return <Failed title={t("Today")} s={s} />; }
  const [{ recall, mixed, minutes, dueCount, returning }, plan, now] = s.data || [{ recall: [], mixed: [] }, null, {}], today = v.studyDate, total = recall.length + mixed.length;
  const dayPlan = now.day || plan?.days?.find(d => d.date === today), planned = now.source === "planner" && dayPlan?.tasks?.length ? dayPlan : null, next = plan?.days?.find(d => d.date > today && !d.rest && d.tasks?.length);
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
  const w = week.data; if (dayPlan?.status === "done" && dayPlan.tasks?.length) return <Done w={w} onSaved={() => setTick(tick + 1)} day={dayPlan} next={next} today={today} plan={plan} opens={v.rolloverAt} />;
  const topics = [...new Set((planned ? planned.tasks : [...recall, ...mixed]).map(x => x.topic))].slice(0, 3), title = topics.length ? list(topics.map(said)) : t("Today’s practice");
  const reason = whyToday({ returning, dueCount, mixed: mixed.length, mode }), planReason = said(dayPlan?.tasks?.[0]?.reason);
  const finish = async () => { setErr(""); try { await api("/plan/day", { method: "PATCH", json: { date: today, action: "complete" } }); setTick(tick + 1); } catch (e) { setErr(e.message); } };
  return (<Screen ground="amber" title={t("Today")} method="today" chips={examFlag(days) && <Chip>{examFlag(days)}</Chip>} note={longDay(today)}>
    {w && <Week w={w} />}
    {total || planned ? <section className="today"><div className="sess"><div className="sess-main"><Flag tone="amber">{sv ? t("In progress") : t("Start here")}</Flag><h2 className="tp">{title}</h2><div className="big"><Count n={planned ? planned.minutes : minutes} /> {t("min")}</div>
        <div style={{ fontSize: "1.1875rem" }}>{!total ? t("No cards for these topics yet. Study them from your own material, then mark the day complete in the plan.") : mode === "recall" ? tn(recall.length, "{n} card, review only", "{n} cards, review only") : t("{cards} and {questions}", { cards: tn(recall.length, "{n} card", "{n} cards"), questions: tn(mixed.length, "{n} mixed question", "{n} mixed questions") })}</div></div>
        <div className="sess-why"><strong>{t("Why today")}:</strong> {planned ? planReason : reason}{!planned && planReason && <p style={{ marginTop: 8 }}>{planReason}</p>}</div></div>
      <div className="row" style={{ marginTop: 22, gap: "12px 28px", alignItems: "center" }}><div className="tk-wrap" style={{ flex: "1 1 320px" }}>
        {sv ? <Ticket href="#app/session">{t("Continue session")}</Ticket> : total ? <Ticket href={`#app/session?minutes=${min}&mode=${mode}`}>{t("Begin session")}</Ticket> : <Ticket href="#app/plan">{t("Open the plan")}</Ticket>}</div>
        {total > 0 && <a className="lk" href="#app/length">{t("Change length")}</a>}{sv && <a className="lk" href={`#app/session?new=1&minutes=${min}&mode=${mode}`} onClick={clearSavedSession}>{t("Start a new session instead")}</a>}
        {dayPlan?.tasks?.length > 0 && !dayPlan.rest && <button type="button" className="lk" onClick={finish}>{t("Mark today complete")}</button>}</div>{err && <Fail m={err} />}
      {when && <p className="small" style={{ marginTop: 14 }}>{t("You planned to study: {when}.", { when })}</p>}
      {now.feasibility?.shortfallHours > 0 && <p className="small" style={{ marginTop: 14 }}><strong>{verdict(now.feasibility)}</strong> <a className="lk" href="#app/plan">{t("See what was left out")}</a></p>}</section>
      : <Empty title={t("Nothing is due today.")} text={dueCount ? t("Choose a different length.") : t("Add study material and the first session is written from it.")} actions={<><Ticket href="#app/materials">{t("Add study material")}</Ticket><a className="lk" href="#app/length">{t("Change length")}</a></>} />}
    {total > 0 && <Short />}<Coming next={next} today={today} plan={plan} /></Screen>);
}
