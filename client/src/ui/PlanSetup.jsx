import { refileAll } from "../lib/refile.js";
import { said, t } from "../lib/i18n.js";
import { useState } from "react";
import { api, session } from "../lib/api.js"; import { useAsync } from "../lib/hooks.js"; import { Fail } from "./parts.jsx"; import { Skeleton, Ticket } from "./ui.jsx";
import DatePicker from "./DatePicker.jsx";
import { DEADLINES, RATINGS, figures, modeOf, rebuildBody, verdict } from "../lib/planform.js";

// Hours needed, hours available, the shortfall, and what was left out and why.
export function Feasibility({ report }) {
  if (!report) return null;
  return (<section className="feas" aria-label={t("Does it fit?")}><h2 className="lab acc">{t("Does it fit?")}</h2>
    <p className={report.shortfallHours > 0 ? "feas-short" : undefined}>{verdict(report)}</p>
    <dl className="feas-figures">{figures(report).map(([k, v]) => <div key={k}><dt className="small">{k}</dt><dd className="N">{v}</dd></div>)}</dl>
    {report.deferred.length > 0 && <details><summary className="lk">{t("Topics left out ({length})", { length: report.deferred.length })}</summary>
      <ul className="feas-list">{report.deferred.map(d => <li key={d.id}><strong>{d.topic}</strong> <span className="small">{said(d.reason)}</span></li>)}</ul></details>}
    <p className="small">{t("The hours a topic needs are our estimate, not a measured figure. Change them in Settings.")}</p></section>);
}

function Chapters({ syllabus, ratings, onRate }) {
  const s = useAsync(() => api(`/syllabus/${syllabus}`), [syllabus]);
  if (s.loading) return <Skeleton label={t("Loading the chapters…")} />; if (s.error) return <Fail m={s.error} retry={s.retry} />;
  const subjects = [...new Set(s.data.units.map(u => u.subject))];
  const name = k => s.data.subjects?.find(x => x.id === k)?.name || k;
  return (<div><h3 className="lab">{t("Rate your chapters")}</h3><p className="small">{t("0 is not studied, 3 is confident. Each choice is saved as you make it.")}</p>
    {subjects.map(k => <details key={k} className="chapters"><summary className="lk">{name(k)}</summary>
      {s.data.units.filter(u => u.subject === k).map(u => <div key={u.id} className="chapter" role="group" aria-label={u.title}><span>{u.title}</span>
        <span className="rate">{RATINGS.map(([v, l]) => <button type="button" key={v} aria-pressed={(ratings[u.id] ?? 0) === v} aria-label={`${v}: ${t(l)}`} title={t(l)} onClick={() => onRate(u.id, v)}>{v}</button>)}</span></div>)}</details>)}</div>);
}

export default function PlanSetup({ onBuilt }) {
  const s = useAsync(() => api("/plan/settings"), []);
  if (s.loading) return <Skeleton label={t("Loading your study plan…")} />; if (s.error) return <Fail m={s.error} retry={s.retry} />;
  return <Form saved={s.data} onBuilt={onBuilt} />;
}

function Form({ saved, onBuilt }) {
  const [form, setForm] = useState({ syllabus: saved.syllabus, mode: modeOf(saved), at: saved.at ? localValue(saved.at) : "", amount: saved.within?.days ?? saved.within?.hours ?? "", unit: saved.within?.hours ? "hours" : "days", hoursPerDay: saved.hoursPerDay, hoursPerTopic: saved.hoursPerTopic });
  const [ratings, setRatings] = useState(saved.ratings), [report, setReport] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const set = k => v => setForm(f => ({ ...f, [k]: v?.target ? v.target.value : v }));
  async function rate(id, v) { const before = ratings; setErr(""); setRatings({ ...ratings, [id]: v }); try { await api("/plan/ratings", { method: "PUT", json: { ratings: { [id]: v } } }); } catch (e) { setRatings(before); setErr(e.message); } }
  async function build() { setErr(""); setMsg(""); setBusy(true);
    try { const d = await api("/plan/rebuild", { method: "POST", json: rebuildBody(form) }); setReport(d.feasibility); setMsg(t("Your plan is built.")); onBuilt?.(d);
      // Once older cards are filed, the plan is built again so that it counts them.
      if (d.refile) refileAll().then(n => n && api("/plan/rebuild", { method: "POST", json: rebuildBody(form) }).then(x => onBuilt?.(x))).catch(() => {}); } catch (e) { setErr(e.message); }
    setBusy(false); }
  const choose = (cur, opts, on, label) => <div className="ops" role="group" aria-label={label}>{opts.map(([v, l]) => <button type="button" key={v} className="op" aria-pressed={cur === v} onClick={() => on(v)}><span className="t">{l}</span></button>)}</div>;
  return (<div className="stack" style={{ "--g": "18px" }}>
    <div><h3 className="lab">{t("Syllabus")}</h3>{choose(form.syllabus, [...saved.syllabuses.map(x => [x.id, x.label]), ["none", t("None: use the topics in my material")]], set("syllabus"), t("Syllabus"))}</div>
    <div><h3 className="lab">{t("Work towards")}</h3>{choose(form.mode, DEADLINES.map(([v, l]) => [v, t(l)]), set("mode"), t("Deadline"))}
      {form.mode === "at" && <div className="field" style={{ marginTop: 12 }}><label className="fd" htmlFor="pat">{t("Exam date and time")}</label><DatePicker id="pat" value={form.at} onChange={set("at")} withTime lang={session.user()?.language} /></div>}
      {form.mode === "within" && <div className="row" style={{ marginTop: 12, alignItems: "flex-end" }}><div className="field" style={{ width: 120 }}><label className="fd" htmlFor="pwn">{t("Within")}</label><input id="pwn" className="in" type="number" min="1" inputMode="numeric" value={form.amount} onChange={set("amount")} /></div>
        <div className="rate" role="group" aria-label={t("Hours or days")}>{["hours", "days"].map(u => <button type="button" key={u} aria-pressed={form.unit === u} onClick={() => set("unit")(u)}>{t(u)}</button>)}</div></div>}</div>
    <div className="row" style={{ gap: 24 }}><div className="field"><label className="fd" htmlFor="phd">{t("Study hours a day")}</label><input id="phd" className="in" type="number" min="0.5" max="16" step="0.5" value={form.hoursPerDay} onChange={set("hoursPerDay")} aria-describedby="pest" /></div>
      <div className="field"><label className="fd" htmlFor="pht">{t("Hours a topic needs")}</label><input id="pht" className="in" type="number" min="0.5" max="50" step="0.5" value={form.hoursPerTopic} onChange={set("hoursPerTopic")} aria-describedby="pest" /></div></div>
    <p className="small" id="pest">{t("{hoursPerDay} hours a day and {hoursPerTopic} hours a topic are our estimates. Change them to suit you.", { hoursPerDay: saved.defaults.hoursPerDay, hoursPerTopic: saved.defaults.hoursPerTopic })}</p>
    {saved.syllabuses.some(x => x.id === form.syllabus) && <Chapters key={form.syllabus} syllabus={form.syllabus} ratings={ratings} onRate={rate} />}
    <div className="tk-wrap"><Ticket busy={busy} onClick={build}>{busy ? t("Building…") : t("Build my plan")}</Ticket></div>
    <div role="status" className="small">{msg}</div>{err && <Fail m={err} />}
    <Feasibility report={report} /></div>);
}

// A saved date, or an ISO moment from an older record, as the local "YYYY-MM-DDTHH:MM" the date picker works with. A date alone keeps its day in every time zone.
function localValue(iso) { if (iso.length === 10) return `${iso}T09:00`; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); }
