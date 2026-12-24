import { refileAll } from "../lib/refile.js";
import { useEffect, useState } from "react";
import { api, session } from "../lib/api.js";
import { said, t, tn } from "../lib/i18n.js";
import { useAsync } from "../lib/hooks.js";
import { Bar, Fail } from "../ui/parts.jsx";
import { Feasibility } from "../ui/PlanSetup.jsx";
import { Flag, Ticket, Tick } from "../ui/ui.jsx";
import { dayName, daysLeft, examFlag, longDay, shortDay, todayStr, weekOf } from "../lib/dates.js";
import { hasReadyMaterial, planKey } from "../lib/session.js";
import Md from "../ui/Md.jsx";
import { Title, Empty, Failed, Load, KIND } from "../ui/shellkit.jsx";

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
  async function build() { setBusy(true); setErr(""); try { if ((await api("/plan/rebuild", { method: "POST", json: {} })).refile) refileAll(); setLocal(await api("/plan")); } catch (e) { setErr(e.message); } setBusy(false); }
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

export default Plan;
