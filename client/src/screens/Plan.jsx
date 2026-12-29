import { refileAll } from "../lib/refile.js";
import { useEffect, useState } from "react";
import { api, session } from "../lib/api.js";
import { said, t, tn } from "../lib/i18n.js";
import { useAsync, useGround } from "../lib/hooks.js";
import { Bar, Fail } from "../ui/parts.jsx";
import { Feasibility } from "../ui/PlanSetup.jsx";
import { Flag, Ticket, Tick } from "../ui/ui.jsx";
import { addDays, dayName, daysLeft, examFlag, longDay, shortDay, todayStr, weekOf } from "../lib/dates.js";
import { hasReadyMaterial, planKey } from "../lib/session.js";
import Md from "../ui/Md.jsx";
import { Chip, Go, Rail, Screen } from "../ui/screen.jsx";
import { Failed, Load, KIND } from "../ui/shellkit.jsx"; import StateCard from "../ui/StateCard.jsx"; import { useNow, viewNow } from "../lib/now.js";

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

// On a narrow screen the strip opens at today, not at Monday. One function, so it runs once.
const openAt = el => { if (el) el.parentNode.scrollLeft = el.offsetLeft - el.parentNode.offsetLeft - 4; };
function Plan() {
  useGround("cream");
  const [tick] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [msg, setMsg] = useState(""), [local, setLocal] = useState(null), [sel, setSel] = useState(null), s = useAsync(() => api("/plan"), [tick]), u = session.user(), days = viewNow(u, useNow()).daysToExam;
  const decks = useAsync(() => api("/decks"), []), noMaterial = !!decks.data && !hasReadyMaterial(decks.data); // with nothing ready there is nothing to schedule
  const nowPlan = local || s.data, keyNow = planKey(nowPlan), [before, setBefore] = useState(null); // before: the earlier minutes by date, when the timetable was rebuilt since the last visit
  useEffect(() => {
    if (!keyNow) return;
    let prev = null; try { prev = JSON.parse(localStorage.getItem("ff.plan.last")); } catch { /* none kept */ }
    if (prev && prev.key !== keyNow) setBefore(prev.days);
    try { localStorage.setItem("ff.plan.last", JSON.stringify({ key: keyNow, days: Object.fromEntries(nowPlan.days.map(d => [d.date, d.minutes || 0])) })); } catch { /* storage full */ }
  }, [keyNow]);
  if (s.loading) return <Load>{t("Loading the timetable…")}</Load>; if (s.error) return <Failed title={t("Plan")} head={t("The plan did not load")} s={s} />;
  const p = local || s.data, today = todayStr(), n = daysLeft(u?.examDate);
  async function build() { setBusy(true); setErr(""); try { if ((await api("/plan/rebuild", { method: "POST", json: {} })).refile) refileAll(); setLocal(await api("/plan")); } catch (e) { setErr(e.message); } setBusy(false); }
  const flag = examFlag(n), chips = <>{u?.examDate && n >= 0 && <Chip tone="amber">{t("Built backwards from exam day")}</Chip>}{flag && <Chip>{flag}</Chip>}</>;
  // No day has a task. The reason is one of those Today goes by (no exam date, exam passed, exam day, no material); a plan with none of them is shown as it is.
  const bare = !p?.days?.some(d => d.tasks?.length); if (bare && decks.loading) return <Load>{t("Loading the timetable…")}</Load>;
  const toSettings = <Ticket href="#app/settings">{t("Open Settings")}</Ticket>, settings = <a className="lk" href="#app/settings">{t("Open Settings")}</a>, files = "#app/materials";
  const empty = !bare ? null : days == null ? { title: t("Set your exam date first."), text: t("The timetable is worked backwards from your exam date and made again after each mock test."), action: toSettings }
    : days < 0 ? { art: "passed", title: t("Exam date passed"), text: t("The exam date you set was {v1}. Set the next one in Settings and the plan will be worked backwards from it.", { v1: longDay(String(u.examDate).slice(0, 10)) }), action: toSettings }
      : days === 0 ? { art: "passed", title: t("Exam day"), text: t("No session is planned for today. Take what you need to the centre and arrive early."), action: <Ticket href="#app/today">{t("Go to Today")}</Ticket> }
      : !p ? { title: t("Your plan is not built yet."), text: t("It is made from your exam date and your topics once you build it."), action: <Ticket busy={busy} onClick={build}>{busy ? t("Building…") : t("Build my plan")}</Ticket>, link: noMaterial ? <a className="lk" href={files}>{t("Add study material")}</a> : settings }
        : noMaterial ? { title: t("No study material yet."), text: t("Add study material and the topics found in it appear here."), action: <Ticket href={files}>{t("Add study material")}</Ticket>, link: settings } : null;
  if (empty) return (<Screen ground="teal" title={t("Plan")} method="plan" chips={flag && <Chip>{flag}</Chip>} rail={<Rail />}><StateCard art="plan" {...empty} />{err && <Fail m={err} />}{p?.feasibility && <Feasibility report={p.feasibility} />}</Screen>);
  const first = weekOf(today)[0], strip = Array.from({ length: 14 }, (_, i) => addDays(first, i)), by = Object.fromEntries((p.days || []).map(d => [d.date, d])), chosen = sel || (by[today] ? today : strip.find(d => by[d]?.tasks?.length) || first), cur = by[chosen], week = weekOf(chosen), ahead = week[0] !== first;
  const can = { complete: cur && !cur.rest && cur.status !== "done" && chosen <= today, defer: cur && !cur.rest && chosen >= today, shorten: cur && !cur.rest && chosen >= today && cur.minutes > 10, skip: cur && !cur.rest && chosen >= today };
  async function act(action) { setErr(""); setMsg(""); try { setLocal(await api("/plan/day", { method: "PATCH", json: { date: chosen, action } })); setMsg({ complete: t("Marked complete."), defer: t("Moved to the next day."), shorten: t("Shortened."), skip: t("Skipped. Nothing is counted as missed.") }[action]); } catch (e) { setErr(e.message); } }
  const weak = p.weakTopics?.[0]?.topic, more = (p.days || []).filter(d => d.date > strip[13]).length;
  const told = d => { const x = by[d]; return !x ? t("No plan") : x.rest ? t("Rest") : x.status === "done" ? t("Complete") : tn(x.tasks.length, "{n} task", "{n} tasks"); };
  return (<Screen ground="teal" title={t("Plan")} method="plan" rail={<Rail />} chips={chips} note={weak ? t("{weak} is the largest gap.", { weak }) : t("Worked out from your deadline, your topics and your results. It is worked out again after each mock test.")}>
    {before && <p role="status" className="small rebuilt">{t("The timetable was rebuilt since you last looked. A day that changed shows how long it was before.")}</p>}
    <section><h2 className="lab acc">{t("The next 14 days")}</h2><div className="wk" role="group" aria-label={t("The next 14 days")}>{strip.map((d, i) => <div key={d} ref={d === today ? openAt : undefined} className="wk-day" style={{ "--k": Math.min(i, 6) }} data-state={d === today ? "today" : by[d]?.rest ? "rest" : by[d]?.status}>
      <button type="button" className="wk-pick" aria-pressed={d === chosen} onClick={() => setSel(d)}><span>{dayName(d)}</span><b>{+d.slice(8)}</b><span>{told(d)}</span>{d === today && <span className="sr">{t("Today")}</span>}</button></div>)}</div></section>
    <section><h2 className="lab acc">{ahead ? t("Next week") : t("This week")}</h2><ol className="wl">{week.map(d => { const p1 = by[d]; return (<li key={d} data-sel={d === chosen}><b className="wl-d">{dayName(d)} {+d.slice(8)}</b>
      <div>{before && p1 && (before[d] ?? 0) !== (p1.minutes || 0) && <div className="was"><s>{before[d] ?? 0} {t("min")}</s> {"→"} <b>{p1.minutes || 0} {t("min")}</b></div>}
        {!p1 ? <p className="small">{t("Not in the plan.")}</p> : p1.rest ? <><b>{t("Rest day")}</b><p className="small">{said(p1.note) || t("Every seventh day is free.")}</p></>
          : <>{p1.tasks.map((x, k) => <p key={k}><b>{said(x.topic)}</b> <span className="num">{t("{n} min · {kind}", { n: x.minutes, kind: t(KIND[x.kind] || x.kind) })}</span>{x.reason && <span className="small wl-w">{said(x.reason)}</span>}</p>)}{p1.status !== "done" && p1.note && <p className="small">{said(p1.note)}</p>}</>}</div>
      <span className="wl-s">{p1?.status === "done" ? <><Tick />{t("Complete")}</> : d === today && <Flag tone="amber">{t("Today")}</Flag>}</span></li>); })}</ol></section>
    <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 40 }}>
      <div className="rl" role="group" aria-label={t("Actions for {v1}", { v1: longDay(chosen) })} style={{ width: "min(520px,100%)" }}>{[["complete", t("Complete")], ["defer", t("Defer")], ["shorten", t("Shorten")], ["skip", t("Skip")]].map(([k, l]) =>
        <button type="button" key={k} className="E" disabled={!can[k]} onClick={() => act(k)} style={!can[k] ? { opacity: .45, cursor: "not-allowed" } : undefined}><span className="lb">{t(l)}</span></button>)}</div>
      <p className="small" style={{ maxWidth: 520 }}>{t("Actions apply to the selected day, {v1}. The order comes from your topics and your recent answers. The app calculates the timetable.", { v1: shortDay(chosen) })}</p></div>
    <div role="status" className="small" style={{ marginTop: 10, minHeight: 24 }}>{msg}</div>{err && <Fail m={err} />}
    {more > 0 && <p className="small">{tn(more, "{n} more day is planned up to your exam date.", "{n} more days are planned up to your exam date.")}</p>}
    {p.note && <p style={{ marginTop: 22, maxWidth: 640 }}><span className="lab acc" style={{ display: "block" }}>{t("A note from the AI")}</span><Md inline>{p.note}</Md></p>}
    {p.source === "planner" && <ExplainPlan key={keyNow} />}
    {p.feasibility && <div style={{ marginTop: 28, maxWidth: 640 }}><Feasibility report={p.feasibility} /></div>}
    {p.weakTopics?.length > 0 && <section style={{ marginTop: 28, maxWidth: 640 }}><h2 className="lab acc">{t("Topics to work on first")}</h2><div className="stack" style={{ marginTop: 10, "--g": "14px" }}>{p.weakTopics.map(w => <div key={w.topic} className="stack" style={{ "--g": "6px" }}><span className="num">{t("{topic}: accuracy {v1}%", { topic: w.topic, v1: Math.round(w.accuracy * 100) })}</span><Bar v={w.accuracy * 100} label={t("{topic} accuracy", { topic: w.topic })} /></div>)}</div></section>}
    <div className="row" style={{ alignItems: "center", gap: 20 }}><Go href="#app/test">{t("Take a mock test")}</Go><span className="small">{t("Its results change what comes next.")}</span></div></Screen>);
}

export default Plan;
