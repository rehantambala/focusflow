import { useCallback, useState } from "react"; import { api, session } from "../lib/api.js"; import { list, said, t, tn } from "../lib/i18n.js"; import { useAsync, useMainAction } from "../lib/hooks.js"; import { isStill } from "../lib/nav.js"; import { kindName, linkFor, names, request, why } from "../lib/chosen.js"; import { partOf } from "../../../shared/choose.js"; import { useNow, viewNow } from "../lib/now.js";
import { dayLetter, dayName, daysBetween, longDay, weekdayWord } from "../lib/dates.js"; import { fmt, signed } from "../lib/session.js"; import { verdict } from "../lib/planform.js"; import { Rich, Ticket } from "../ui/ui.jsx"; import Board from "../ui/Board.jsx"; import { Failed, KIND, Load } from "../ui/shellkit.jsx";
import { Fail } from "../ui/parts.jsx"; import { Cards, Chip, Go, Hero, Known, Method, Screen, Stats } from "../ui/screen.jsx"; import { LookBack, SmallStep } from "../ui/EndOfDay.jsx"; import { isOn } from "../lib/methods.js"; import { clearSavedSession, sessionWithout } from "./Session.jsx";
import DatePicker from "../ui/DatePicker.jsx"; import { tz } from "../landing/Landing.jsx";

const TEN = "#app/session?new=1&only=short";
// Monday to Sunday as it went: done, rest, today, or still to come. The sentence is made from the same counts.
function Week({ w }) {
  const words = d => (d.state === "done" ? t("Done") : d.state === "rest" ? t("Rest") : d.isToday ? t("Today") : d.state === "next" ? t("Next") : null);
  return (<section className="wkx box" aria-labelledby="wkx-h"><h2 className="lab acc" id="wkx-h">{t("This week")}</h2><p>{w.studyDays ? tn(w.studyDays, "{n} study day done.", "{n} study days done.") : t("No study day finished yet this week.")}{w.restDays > 0 && ` ${t("1 rest day taken.")}`}</p>
    <ol>{w.days.map(d => <li key={d.date} data-state={d.state} aria-current={d.isToday ? "date" : undefined}><span className="wkx-d"><span className="wide">{dayName(d.date)}</span><span className="slim" aria-hidden="true">{dayLetter(d.date)}</span></span><span>{words(d) || <><span aria-hidden="true">–</span><span className="sr">{t("Nothing finished")}</span></>}</span></li>)}</ol></section>);
}
const Short = () => (<section className="short"><div><h2 className="lab acc">{t("Short on time?")}</h2><p>{t("The ten-minute day: mistakes that are due first, then due cards, then one mixed question.")}</p></div><Go href={TEN}>{t("Ten-minute day")}</Go></section>);
const Coming = ({ next, today, plan, children }) => (<section className="box"><h2 className="lab acc">{next ? daysBetween(today, next.date) === 1 ? t("Tomorrow, about {n} min", { n: next.minutes }) : t("{day}, about {n} min", { day: weekdayWord(next.date), n: next.minutes }) : t("Next")}</h2>
  {next ? <ul className="tasks">{next.tasks.map((x, i) => <li key={i}><b>{said(x.topic)}</b> <span>{said(x.reason) || (KIND[x.kind] ? t(KIND[x.kind]) : "")}</span></li>)}</ul> : <p>{plan ? t("No later day with a session is planned.") : t("Your timetable appears here once it is built.")} <a className="lk" href="#app/plan">{t("Open the plan")}</a></p>}{children}</section>);
// Every task of today's plan is finished.
function Done({ w, onSaved, day, next, today, plan, opens }) {
  const [shut, setShut] = useState(() => { try { return localStorage.getItem("ff.closed") === today; } catch { return false; } }), now = w?.days.find(d => d.isToday), quiz = w?.lastQuiz;
  const close = () => { try { localStorage.setItem("ff.closed", today); } catch { /* shown until the page is left */ } setShut(true); };
  return (<Screen title={t("Done")} method={isOn("lookBack") || isOn("smallStep") ? "done" : undefined} chips={<Chip tone="mark">{t("Study day complete")}</Chip>} note={t("The next study day opens at {rolloverAt}.", { rolloverAt: opens })}>
    <Stats items={[{ value: t("{n} of {total}", { n: day.tasks.length, total: day.tasks.length }), label: t("tasks finished") }, ...(now ? [{ value: now.minutes, label: t("minutes studied, goal {goal}", { goal: w.goalMinutes }) }] : []), ...(quiz ? [{ value: signed(quiz.marks), label: t("marks on the last quiz, of {n}", { n: fmt(quiz.possible) }) }] : [])]} />
    {w && <Week w={w} />}{w && isOn("smallStep") && <SmallStep key={w.step?.id} step={w.step} onSaved={onSaved} />}{w && isOn("lookBack") && <LookBack saved={w.lookBack} />}<Coming next={next} today={today} plan={plan}>{shut ? <p role="status"><b>{t("Closed for today.")}</b></p> : <div className="row"><Go onClick={close}>{t("Close for today")}</Go><Go href={TEN}>{t("Ten more minutes today")}</Go></div>}</Coming></Screen>);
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
const ago = s => String(s).slice(0, 10), known = rows => (rows || []).filter(x => x.total >= 3 && x.correct / x.total >= .7).sort((a, b) => b.correct / b.total - a.correct / a.total || b.total - a.total).slice(0, 3);
const NOTE = () => t("Each topic is marked by the share of your answers that were right. The bare letters are still to learn.");
// What is kept on this device only: the things set out for the exam, and that the exam is over. Both belong to one exam date.
const kept = (key, date) => { try { const x = JSON.parse(localStorage.getItem(key)); return x?.date === date ? x : { date }; } catch { return { date }; } }, keep = (key, x) => { try { localStorage.setItem(key, JSON.stringify(x)); } catch { /* shown until the page is left */ } };
const GoodNight = () => <Board n={0} mark="none" text={t("Good night")} alt={t("A classroom board that says Good night")} />;

// The evening before: the mistake book is the only study offered, and three things to set out.
const OUT = [["clip", "Admit card", "With the same photograph identity you registered.", "It is ready"], ["pens", "Two pens, a pencil", "Check that both pens write.", "They are ready"], ["way", "The way there", "Know the route, and the time at which you must leave.", "I know it"]];
function Eve({ u, chosen, evening }) {
  const date = ago(u.examDate), [out, setOut] = useState(() => kept("ff.out", date)), has = chosen?.ids.length > 0, flip = k => { const x = { ...out, [k]: !out[k] }; setOut(x); keep("ff.out", x); };
  useMainAction(has ? { label: t("Read"), href: "#app/notebook" } : null);
  return (<><Hero tone="dk" title={evening ? t("One book tonight") : t("One book today")} line={has ? t("Only your mistakes. Then sleep.") : t("Your mistake book has nothing open. Rest.")} board={<GoodNight />}>
    {has && <Say c={chosen} />}<p>{has ? `${why(chosen)} ${t("{n} minutes.", { n: chosen.minutes })}` : t("It is the day before. Nothing new is set.")}</p>{has && <div className="row"><Ticket className="big" href="#app/notebook">{t("Open the mistake book")}</Ticket></div>}</Hero>
    <Cards title={t("Then set these out")} note={t("Cross each one off when it is by the door.")} items={OUT.map(([art, head, text, ready]) => ({ art, title: t(head), text: t(text), done: out[art], onDone: true, action: <Ticket aria-pressed={!!out[art]} onClick={() => flip(art)}>{out[art] ? t("Undo") : t(ready)}</Ticket> }))} /></>);
}
// The day itself, and once it is over. Only totals the API returns are shown, and one with nothing behind it is left out.
function ExamDay({ u }) {
  const date = ago(u.examDate), [sat, setSat] = useState(() => !!kept("ff.sat", date).sat), name = u.name?.trim().split(/\s+/)[0], s = useAsync(() => Promise.all([api("/progress"), api("/mistakes"), api("/progress/exam")]), []);
  const finish = useCallback(() => { keep("ff.sat", { date, sat: true }); setSat(true); scrollTo({ top: 0, behavior: "instant" }); document.getElementById("main")?.focus({ preventScroll: true }); }, [date]), [rows, book, exam] = s.data || [];
  useMainAction(sat ? null : { label: t("Finished"), onClick: finish });
  if (!sat) { const best = known(rows);
    return (<><Hero tone="sun" title={name ? t("Go well, {name}", { name }) : t("Go well")} line={t("Today is the day")} board={<Board fig />}><p>{t("Congratulations on reaching this day. No session is set. Read each question twice, and begin with what you know.")}</p>
      <div className="row"><Ticket className="big" onClick={finish}>{t("I have finished my examination")}</Ticket></div></Hero>
      {best.length > 0 && <Cards title={t("You know these best")} note={t("Look for them first in the paper.")} items={best.map(x => ({ key: x.topic, big: `${x.correct}/${x.total}`, title: said(x.topic), text: t("Answers right so far.") }))} />}</>); }
  const right = (rows || []).reduce((n, x) => n + x.correct, 0), total = (rows || []).reduce((n, x) => n + x.total, 0), put = book ? book.counts.total - book.counts.open : 0, mock = exam?.latestMock;
  const did = [total > 0 && { key: "a", big: right, title: t("Questions right"), text: t("Out of the {n} you answered.", { n: total }) }, put > 0 && { key: "b", big: put, title: t("Mistakes put right"), text: t("Each answered correctly twice in a row.") }, mock && { key: "c", big: signed(Math.round(mock.netMarks * 100) / 100), title: t("Marks in your latest mock test"), text: t("Out of {n}.", { n: fmt(mock.maxMarks) }) }].filter(Boolean);
  return (<><Hero key="sat" tone="fin" title={name ? t("Congratulations, {name}", { name }) : t("Congratulations")} line={t("You have sat your examination.")} board={<Board fig mark="all" />} back={<svg className="back" viewBox="0 0 1400 840" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M-90 150C400 60 1000 70 1480 170C1000 180 420 240-90 340C420 290 1000 310 1480 400C1000 410 400 470-90 570C420 520 1000 540 1480 640C1000 650 500 690 300 730" /></svg>}>
    <p>{t("Whatever the result, every mark on this page was earned by you.")}</p>{did.length > 0 && <div className="row"><a className="tk big" href="#did" onClick={e => { e.preventDefault(); document.getElementById("did")?.scrollIntoView({ behavior: isStill() ? "auto" : "smooth" }); }}>{t("See what you did")}</a></div>}</Hero>
    {s.loading ? <div className="part"><p role="status">{t("Loading…")}</p></div> : s.error ? <div className="part"><Fail m={s.error} retry={s.retry} /></div> : <div id="did">{did.length > 0 && <Cards title={t("What you did")} items={did} />}<Known topics={rows} title={t("What you know")} note={NOTE()} /></div>}</>);
}
const SAY = { one: "{a}", two: "{a} and {b}", as: "{a} as {kind}", both: "{a} and {b} as {kind}" };
const Say = ({ c }) => { const [a, b] = names(c); return <p className="why"><span className="sr">{t("Chosen for you")}: </span><Rich text={t(SAY[c.kind ? b ? "both" : "as" : b ? "two" : "one"])} parts={{ a: <b>{a}</b>, b: <b>{b}</b>, kind: <b>{kindName(c)}</b> }} /></p>; };
function Passed({ u, min }) {
  const [date, setDate] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const s = useAsync(async () => { const [now, found] = await Promise.all([api(`/session?minutes=${min}&mode=recall`), api("/analysis")]); return { due: now.dueCount, weak: found.weak }; }, [min]);
  const toDate = useCallback(() => { const el = document.getElementById("nd"); el?.scrollIntoView({ block: "center" }); el?.focus({ preventScroll: true }); }, []); useMainAction({ label: t("Set date"), onClick: toDate });
  async function save(e) {
    e.preventDefault(); if (busy) return; setErr(""); setBusy(true);
    try { await saveExamDate(date); document.getElementById("main")?.focus(); dispatchEvent(new Event("ff-language")); } // App draws every part again, so the days left in the header change with the page
    catch (x) { setErr(x.message); setBusy(false); }
  }
  return (<><Hero title={t("Your exam has passed")} line={<Rich text={t("Set the {next}")} parts={{ next: <span className="hl">{t("next one")}</span> }} />} board={<Board fig />}><p>{t("The date you gave was {date}. Your cards, your mistake book and your results are kept.", { date: longDay(ago(u.examDate)) })}</p>
    <div className="row"><Ticket className="big" onClick={toDate}>{t("Set the next date")}</Ticket></div></Hero>
    <div className="part stack"><div style={SIDE}>
      <form className="box" onSubmit={save} noValidate><h2 className="lab acc">{t("Your exam")}</h2><div className="field"><label className="fd" htmlFor="nd">{t("Exam date")}</label><DatePicker id="nd" value={date} onChange={setDate} /></div>
        <div className="row"><Go type="submit" busy={busy}>{t("Save")}</Go></div>{err && <Fail m={err} />}</form>
      <section className="box"><h2 className="lab acc">{t("Review due cards")}</h2><p>{t("Cards due today only. Nothing is marked as missed.")}</p><div className="row"><Go href={`#app/session?new=1&minutes=${min}&mode=recall`}>{t("Keep revising")}</Go></div></section></div>
    {s.loading ? <p role="status">{t("Loading…")}</p> : s.error ? <Fail m={s.error} retry={s.retry} /> : <Figures {...s.data} />}
    <div className="row"><a className="lk" href="#app/progress">{t("Progress")}</a><a className="lk" href="#app/notebook">{t("Mistake book")}</a></div></div></>);
}
// After the stop time. Nothing is set, and the only way on is tomorrow's plan.
function Late({ v }) {
  useMainAction({ label: t("Plan"), href: "#app/plan" });
  return (<Hero tone="dk" title={t("It is late")} line={t("Your work is saved. Please rest.")} board={<GoodNight />}><p>{t("No new tasks are shown between {stopAt} and {rolloverAt}. The next study day opens at {rolloverAt}.", { stopAt: v.stopAt, rolloverAt: v.rolloverAt })}</p>
    <div className="row"><Ticket className="big" href="#app/plan">{t("See the plan")}</Ticket><a className="lk" href="#app/settings">{t("Open Settings")}</a></div></Hero>);
}
const First = () => { useMainAction({ label: t("Materials"), href: "#app/materials" }); return (<Hero title={t("Begin with your notes")} line={<Rich text={t("Nothing to study {yet}")} parts={{ yet: <span className="hl">{t("yet")}</span> }} />} board={<Board fig />}><p>{t("Hand over one lecture, chapter or paper. The first questions are written from it.")}</p>
  <div className="row"><Ticket className="big" href="#app/materials">{t("Hand over your notes")}</Ticket></div></Hero>); };
const TASK_ART = ["weak", "sum", "check", "file"], PART = { morning: "This morning: {topic}", afternoon: "This afternoon: {topic}", evening: "This evening: {topic}" };
export default function Today() {
  // What shows is a pure function of the exam date, the time now, the learner's time zone, rollover hour and stop time (shared/studyday.js).
  const u = session.user(), v = viewNow(u, useNow()), days = v.daysToExam, over = v.mode === "passed", late = v.mode === "late", still = late || over || v.mode === "examday";
  const [min] = useState(+localStorage.getItem("ff.minutes") || 25), [tick, setTick] = useState(0);
  const week = useAsync(() => (v.mode === "normal" ? api("/me/week") : Promise.resolve(null)), [v.studyDate, v.mode, tick]);
  // /today comes first: it plans again from today when a day was missed, and says so. The session is then asked for as the chosen methods need it, so the page names what will open.
  const s = useAsync(async () => { if (still) return null; const now = await api("/today"), ask = now.chosen && request(now.chosen, { due: now.due.length });
    const [plan, book, rows, open] = await Promise.all([api("/plan"), api("/mistakes"), api("/progress"), ask && days !== 1 ? api(`/session?${ask}`) : null]); return { now, plan, counts: book.counts, rows, open }; }, [v.mode, v.studyDate, days, tick]);
  if (late) return <Late v={v} />; if (over) return <Passed u={u} min={min} />; if (v.mode === "examday") return <ExamDay u={u} />;
  if (s.loading || (!s.data && !s.error)) return <Load>{t("Loading today’s session…")}</Load>; if (s.error) return <Failed s={s} />;
  if (days === 1) return <Eve u={u} chosen={s.data.now.chosen} evening={v.minutes >= 17 * 60} />;
  return <Normal key={tick} d={s.data} v={v} days={days} w={week.data} again={() => setTick(tick + 1)} />;
}
function Normal({ d: { now, plan, counts, rows, open }, v, days, w, again }) {
  const chosen = now.chosen || { ids: [], kind: null, minutes: 25, reason: "nothing" }, today = v.studyDate, due = now.due.length, [[sv, lost]] = useState(() => sessionWithout(now.decks)), when = localStorage.getItem("ff.when"), [err, setErr] = useState("");
  const whole = now.day || plan?.days?.find(d => d.date === today), gone = now.without || [], tasks = (whole?.tasks || []).filter(x => !gone.includes(x.topic)), dayPlan = whole, planned = now.source === "planner" && tasks.length ? whole : null, next = plan?.days?.find(d => d.date > today && !d.rest && d.tasks?.length);
  const total = open ? open.recall.length + open.mixed.length : 0, own = !open && chosen.ids.length > 0, ready = own || total > 0, first = open?.recall[0]?.topic || open?.mixed[0]?.topic, topic = first && said(first);
  const href = sv ? "#app/session" : linkFor(chosen, { due }), go = sv ? t("Continue session") : chosen.ids[0] === "book" ? t("Begin with your mistakes") : chosen.ids[0] === "mock" ? t("Begin the paper") : topic ? t("Begin with {topic}", { topic }) : t("Begin session");
  const done = dayPlan?.status === "done" && dayPlan.tasks?.length > 0; useMainAction(done || !(ready || sv) ? null : { label: sv ? t("Continue") : t("Begin"), href });
  if (done) return <Done w={w} onSaved={again} day={dayPlan} next={next} today={today} plan={plan} opens={v.rolloverAt} />;
  const bare = gone.length > 0 && !tasks.length, missing = gone.length > 0 && <p className="note">{tn(gone.length, "You have no material on {topics}, so it is not among today’s tasks.", "You have no material on {topics}, so they are not among today’s tasks.", { topics: list(gone.slice(0, 3).map(said)) })}{gone.length > 3 && ` ${t("{n} more topics are left out.", { n: gone.length - 3 })}`} <a className="lk" href="#app/materials">{t("Add study material")}</a></p>;
  const ended = lost && <p className="note" role="status">{t("The file of your last session was deleted, so that session cannot go on. A new one is ready when you are.")}</p>;
  if (!ready && !sv && !planned && !bare) return due || rows.length || counts.total ? <Rest days={days} next={next} today={today} plan={plan} w={w} /> : <First />;
  const finish = async () => { setErr(""); try { await api("/plan/day", { method: "PATCH", json: { date: today, action: "complete" } }); again(); } catch (e) { setErr(e.message); } };
  const cards = [...tasks.map((x, i) => ({ key: `t${i}`, art: TASK_ART[i % 4], title: said(x.topic), text: said(x.reason) || t(KIND[x.kind] || x.kind), action: <span className="chip">{t("{n} min", { n: x.minutes })}</span> })),
    due > 0 && { key: "due", art: "fan", title: tn(due, "{n} card due", "{n} cards due"), text: t("They are due again today, before you forget them."), action: <Ticket href="#app/session?new=1&minutes=25&mode=recall">{t("Review")}</Ticket> },
    counts.due > 0 && { key: "book", art: "book", title: tn(counts.due, "{n} mistake", "{n} mistakes"), text: t("Ready to be tried again. Put them right."), action: <Ticket href="#app/session?new=1&only=mistakes">{t("Try again")}</Ticket> }].filter(Boolean);
  const short = now.feasibility?.shortfallHours > 0 && <p><strong>{verdict(now.feasibility)}</strong> <a className="lk" href="#app/plan">{t("See what was left out")}</a></p>; // said whether or not a task is left to show
  return (<><Hero title={days == null ? t("Today") : t("{n} days remain", { n: days })} line={days != null && days <= 7 ? <Rich text={t("Only what {matters} now")} parts={{ matters: <span className="hl">{t("matters")}</span> }} /> : topic ? <Rich text={t(PART[partOf(Math.floor(v.minutes / 60))])} parts={{ topic: <span className="hl">{topic}</span> }} /> : longDay(today)} board={<Board fig />}>
      {chosen.ids.length > 0 && <Say c={chosen} />}<p>{bare && !ready ? t("Nothing in today’s plan can be studied yet. Add notes on one of its topics, and its cards and questions appear here.") : ready || !planned ? `${why(chosen)}${ready ? ` ${t("{n} minutes.", { n: own ? chosen.minutes : open.minutes })}` : ""}` : t("No cards for these topics yet. Study them from your own material, then mark the day complete in the plan.")}</p>{now.missed && <p className="note">{t("A day was missed or not marked complete, so the plan was made again from today.")}</p>}{ended}{missing}{when && <p>{t("You planned to study: {when}.", { when })}</p>}
      <div className="row"><Ticket className="big" href={ready || sv ? href : bare ? "#app/materials" : "#app/plan"}>{ready || sv ? go : bare ? t("Add study material") : t("Open the plan")}</Ticket>{sv ? <a className="lk" href={linkFor(chosen, { due })} onClick={clearSavedSession}>{t("Start a new session instead")}</a> : ready && <a className="lk" href="#app/length">{t("I have less time today")}</a>}</div></Hero>
    {cards.length > 0 && <Cards title={t("Today’s tasks")} note={longDay(today)} items={cards}>
      <div className="row">{dayPlan?.tasks?.length > 0 && !dayPlan.rest && <button type="button" className="lk" onClick={finish}>{t("Mark today complete")}</button>}<a className="lk" href="#app/methods">{t("How methods are chosen")}</a></div>{err && <Fail m={err} />}
      {short}</Cards>}
    <div className="part stack">{!cards.length && short}{w && <Week w={w} />}{ready && <Short />}<Coming next={next} today={today} plan={plan} /><Method k="today" /></div>
    <Known topics={rows} title={t("What you know")} note={NOTE()} /></>);
}
// Material is there, but nothing is due, new or open.
function Rest({ days, next, today, plan, w }) {
  return (<><Hero title={days == null ? t("Today") : t("{n} days remain", { n: days })} line={t("Nothing is due today.")} board={<Board fig />}><p>{t("Cards come back on their own dates. You may rest, or practise.")}</p><div className="row"><Ticket className="big" href="#app/practice">{t("Choose practice")}</Ticket><a className="lk" href="#app/materials">{t("Add study material")}</a></div></Hero>
    <div className="part stack">{w && <Week w={w} />}<Coming next={next} today={today} plan={plan} /></div></>);
}
