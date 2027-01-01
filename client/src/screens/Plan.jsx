import { refileAll } from "../lib/refile.js";
import { useEffect, useState } from "react";
import { api, session } from "../lib/api.js"; import { Agreed, askAgents, ByApp } from "../ui/Explain.jsx";
import { said, t, tn } from "../lib/i18n.js";
import { useAsync, useGround } from "../lib/hooks.js";
import { Bar, Fail } from "../ui/parts.jsx";
import { Feasibility } from "../ui/PlanSetup.jsx";
import { Scratch, Ticket } from "../ui/ui.jsx";
import { addDays, dayName, daysLeft, examFlag, longDay, todayStr, weekOf } from "../lib/dates.js";
import { hasReadyMaterial, planKey } from "../lib/session.js";
import Md from "../ui/Md.jsx";
import { Chip, Go, Screen } from "../ui/screen.jsx";
import { Failed, Load, KIND } from "../ui/shellkit.jsx"; import StateCard from "../ui/StateCard.jsx"; import { useNow, viewNow } from "../lib/now.js";

/* ---------- Plan ---------- */
// Who decided the order of the topics, and the way to ask the two agents. What they ordered is read from the days themselves, so a day the learner has changed since is told as it is now.
function Decided({ p, today, onPlan }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), order = p.days.filter(d => d.date >= today).flatMap(d => (d.tasks || []).filter(x => x.by === "planner").map(x => ({ date: d.date, topic: x.topic, reason: x.reason })));
  async function ask() { setBusy(true); setErr(""); try { await askAgents(); onPlan(await api("/plan")); } catch (e) { setErr(e.message); } setBusy(false); }
  return <section className="box"><h2 className="ser">{t("Who decided your plan")}</h2>{order.length > 0 ? <Agreed found={p.agents?.found || []} order={order} /> : <ByApp>{t("The order of your topics follows fixed rules in the app.")}</ByApp>}<p>{t("A model never changes the minutes, the free days or the exam date.")}</p>
    {p.source === "planner" && <div className="row"><button type="button" className="lk" disabled={busy} onClick={ask}>{busy ? t("The Analyst and the Planner are looking at your plan…") : t("Ask the Analyst and the Planner")}</button></div>}{err && <><p>{t("The plan made by the app stands. The Analyst and the Planner changed nothing.")}</p><Fail m={err} /></>}</section>;
}

function Plan() {
  useGround("paper");
  const [tick] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [msg, setMsg] = useState(""), [local, setLocal] = useState(null), [sel, setSel] = useState(null), s = useAsync(() => api("/plan"), [tick]), u = session.user(), days = viewNow(u, useNow()).daysToExam;
  const decks = useAsync(() => api("/decks"), []), noMaterial = !!decks.data && !hasReadyMaterial(decks.data); // with nothing ready there is nothing to schedule
  const nowPlan = local || s.data, keyNow = planKey(nowPlan), [before, setBefore] = useState(null); // before: the earlier minutes by date, when the timetable was rebuilt since the last visit
  useEffect(() => {
    if (!keyNow) return;
    let prev = null; try { prev = JSON.parse(localStorage.getItem("ff.plan.last")); } catch { /* none kept */ }
    if (prev && prev.key !== keyNow) setBefore(prev.days);
    try { localStorage.setItem("ff.plan.last", JSON.stringify({ key: keyNow, days: Object.fromEntries(nowPlan.days.map(d => [d.date, d.minutes || 0])) })); } catch { /* storage full */ }
  }, [keyNow]);
  if (s.loading) return <Load>{t("Loading the timetable…")}</Load>; if (s.error) return <Failed head={t("The plan did not load")} s={s} />;
  const p = local || s.data, today = todayStr(), n = daysLeft(u?.examDate);
  async function build() { setBusy(true); setErr(""); try { if ((await api("/plan/rebuild", { method: "POST", json: {} })).refile) refileAll(); setLocal(await api("/plan")); } catch (e) { setErr(e.message); } setBusy(false); }
  const flag = examFlag(n), chips = <>{u?.examDate && n >= 0 && <Chip tone="mark">{t("Built backwards from exam day")}</Chip>}{flag && <Chip>{flag}</Chip>}</>;
  // No day has a task. The reason is one of those Today goes by (no exam date, exam passed, exam day, no material); a plan with none of them is shown as it is.
  const bare = !p?.days?.some(d => d.tasks?.length); if (bare && decks.loading) return <Load>{t("Loading the timetable…")}</Load>;
  const toSettings = <Ticket className="big" href="#app/settings">{t("Open Settings")}</Ticket>, settings = <a className="lk" href="#app/settings">{t("Open Settings")}</a>, files = "#app/materials";
  const empty = !bare ? null : days == null ? { title: t("No plan yet"), line: t("It needs one date."), text: t("The timetable is worked backwards from your exam date and made again after each mock test."), action: toSettings }
    : days < 0 ? { title: t("Exam date passed"), text: t("The exam date you set was {v1}. Set the next one in Settings and the plan will be worked backwards from it.", { v1: longDay(String(u.examDate).slice(0, 10)) }), action: toSettings }
      : days === 0 ? { title: t("Exam day"), line: t("No session is planned for today."), text: t("Take what you need to the centre and arrive early."), action: <Ticket className="big" href="#app/today">{t("Go to Today")}</Ticket> }
      : !p ? { title: t("No plan yet"), line: t("Your plan is not built yet."), text: t("It is made from your exam date and your topics once you build it."), action: <Ticket className="big" busy={busy} onClick={build}>{busy ? t("Building…") : t("Build my plan")}</Ticket>, link: noMaterial ? <a className="lk" href={files}>{t("Add study material")}</a> : settings }
        : noMaterial ? { title: t("No notes yet"), line: t("Questions are made only from your own material."), text: t("Add study material and the topics found in it appear here."), action: <Ticket className="big" href={files}>{t("Add study material")}</Ticket>, link: settings } : null;
  if (empty) return (<><StateCard on="plan" {...empty}>{err && <Fail m={err} />}</StateCard>{p?.feasibility && <div className="part"><Feasibility report={p.feasibility} /></div>}</>);
  const first = weekOf(today)[0], strip = Array.from({ length: 14 }, (_, i) => addDays(first, i)), by = Object.fromEntries((p.days || []).map(d => [d.date, d])), chosen = sel || (by[today] ? today : strip.find(d => by[d]?.tasks?.length) || first), cur = by[chosen], open = cur && !cur.rest && cur.status !== "done";
  const can = { complete: open && chosen <= today, defer: open && chosen >= today, shorten: open && chosen >= today && cur.minutes > 10, skip: open && chosen >= today };
  async function act(action) { setErr(""); setMsg(""); try { setLocal(await api("/plan/day", { method: "PATCH", json: { date: chosen, action } })); setMsg({ complete: t("Marked complete."), defer: t("Moved to the next day."), shorten: t("Shortened."), skip: t("Skipped. Nothing is counted as missed.") }[action]); } catch (e) { setErr(e.message); } }
  const more = (p.days || []).filter(d => d.date > strip[13]).length, was = d => (before && by[d] && (before[d] ?? 0) !== (by[d].minutes || 0) ? t("Before: {before} minutes. Now: {now} minutes.", { before: before[d] ?? 0, now: by[d].minutes || 0 }) : "");
  const about = d => { const x = by[d], first = x?.tasks?.[0]; return !x ? "" : x.rest ? t("Rest") : first ? (first.kind === "test" ? t("Mock test") : said(first.topic)) : ""; };
  return (<Screen title={t("Plan")} method="plan" chips={chips} note={u?.examDate ? t("Worked backwards from {date}, and made again after each mock test.", { date: longDay(String(u.examDate).slice(0, 10)) }) : t("Made again after each mock test.")}>
    {p.missedOn === viewNow(u, Date.now()).studyDate ? <p role="status" className="note rebuilt">{t("A day was missed or not marked complete, so the plan was made again from today.")}</p> : before && <p role="status" className="note rebuilt">{t("The timetable was rebuilt since you last looked. A day that changed shows how long it was before.")}</p>}
    <ul className="days" aria-label={t("The next 14 days")}>{strip.map(d => { const x = by[d], done = x?.status === "done"; return (<li key={d}><button type="button" className="day" data-state={d === today ? "today" : done ? "done" : !x || x.rest ? "rest" : undefined} data-over={done || undefined} aria-pressed={d === chosen} onClick={() => { setSel(d); setMsg(""); }}>
      {done && <Scratch />}<small>{dayName(d)}</small><b className="cap">{+d.slice(8)}</b><span className="ser">{about(d)}</span><span className="sr">{[d === today && t("Today"), done && t("Complete"), !x && t("Not in the plan."), was(d)].filter(Boolean).join(" ")}</span></button></li>); })}</ul>
    <section className="box day-x"><div aria-live="polite"><h2 className="ser">{chosen === today ? t("{date}, today", { date: longDay(chosen) }) : longDay(chosen)}</h2>
      {!cur ? <p>{t("Not in the plan.")}</p> : cur.rest ? <p>{said(cur.note) || t("Every seventh day is free.")}</p> : <>{cur.status === "done" && <p><b>{t("Complete")}.</b></p>}{cur.tasks.map((x, k) => <p key={k}><b>{said(x.topic)}, {t("{n} min · {kind}", { n: x.minutes, kind: t(KIND[x.kind] || x.kind) })}</b>{x.by === "planner" && <> {t("Rescheduled by the Planner")}.</>}{x.reason && <> {x.by === "planner" ? <Md inline>{x.reason}</Md> : said(x.reason)}</>}</p>)}{open && cur.note && <p>{said(cur.note)}</p>}</>}{was(chosen) && <p className="small">{was(chosen)}</p>}</div>
      {open && <div className="row" role="group" aria-label={t("Actions for {v1}", { v1: longDay(chosen) })}>{chosen === today && <Go href="#app/session">{t("Begin")}</Go>}{can.defer && <Go tone="out" onClick={() => act("defer")}>{t("Move to the next day")}</Go>}{can.shorten && <Go tone="out" onClick={() => act("shorten")}>{t("Shorten")}</Go>}{can.complete && <Go tone="out" onClick={() => act("complete")}>{t("Mark as complete")}</Go>}{can.skip && <button type="button" className="lk" onClick={() => act("skip")}>{t("Skip")}</button>}</div>}
      <p role="status" className="day-m">{msg}</p>{err && <Fail m={err} />}</section>
    {more > 0 && <p>{tn(more, "{n} more day is planned up to your exam date.", "{n} more days are planned up to your exam date.")}</p>}
    <div className="two">{p.weakTopics?.length > 0 && <section className="box"><h2 className="ser">{t("Topics to work on first")}</h2>{p.weakTopics.map(w => <div key={w.topic} className="wt"><span>{t("{topic}: accuracy {v1}%", { topic: w.topic, v1: Math.round(w.accuracy * 100) })}</span><Bar v={w.accuracy * 100} label={t("{topic} accuracy", { topic: w.topic })} /></div>)}</section>}
      <section className="box"><h2 className="ser">{t("Mock test")}</h2><p>{t("Its results change what comes next.")}</p><div className="row"><Go href="#app/test">{t("Take a mock test")}</Go></div>
        {p.note && <p><b>{t("A note from the AI")}.</b> <Md inline>{p.note}</Md></p>}</section></div>
    <Decided p={p} today={today} onPlan={setLocal} />
    {p.feasibility && <div className="box"><Feasibility report={p.feasibility} /></div>}</Screen>);
}

export default Plan;
