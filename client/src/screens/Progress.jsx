import { useEffect, useState } from "react";
import { api } from "../api.js";
import { refileAll, subscribe } from "../refile.js";
import { t, tn } from "../i18n.js";
import { useAsync } from "../hooks.js";
import { Ring, Count, Ticket } from "../ui.jsx";
import { mistakeLine, confidenceLine, workFirst } from "../session.js";
import Heatmap from "../Heatmap.jsx";
import { Title, Empty, Failed, Load } from "../shellkit.jsx";

/* ---------- Progress ---------- */
const pc = (c, n) => `${Math.round(c / n * 100)}%`;
function Refile({ onFiled }) {
  const [s, set] = useState({}); useEffect(() => subscribe(set), []);
  return (<div style={{ marginTop: 14 }}><button type="button" className="lk" disabled={s.running} onClick={() => refileAll().then(n => n && onFiled())}>{s.running ? t("Filing upload {n} of {total}", { n: Math.min(s.done + 1, s.total), total: s.total }) : t("File cards under the syllabus")}</button>
    <p className="small" role="status">{s.running || s.filed == null ? "" : [s.error, s.of ? t("{n} of {m} cards filed.", { n: s.filed, m: s.of }) : s.failed || s.error ? "" : t("No further cards could be filed."),
      s.failed ? tn(s.failed, "{n} upload could not be filed.", "{n} uploads could not be filed.") : "", s.exhausted ? t("Today’s allowance for the study agents is used up, so filing stopped.") : ""].filter(Boolean).join(" ")}</p></div>);
}
// Columns run from the oldest week that holds an answer (at least four columns) to the last seven days, so the table has no run of empty weeks.
function Progress() {
  const s = useAsync(() => Promise.all([api("/progress"), api("/calibration"), api("/confidence"), api("/analysis"), api("/mistakes").catch(() => [])]), []);
  if (s.loading) return <Load>{t("Loading evidence…")}</Load>; if (s.error) return <Failed title={t("Progress")} s={s} />;
  const [rows, cal, conf, analysis, mistakes] = s.data;
  if (!rows.length) return (<><Title m={44} x={84}>{t("Progress")}</Title><div style={{ marginTop: 24 }}><Empty title={t("No practice evidence yet.")} text={t("Finish a session or a mock test and your results appear here, by topic.")} actions={<Ticket href="#app/practice">{t("Go to Practice")}</Ticket>} /></div><Heatmap analysis={analysis} />{analysis.syllabus && <Refile onFiled={s.retry} />}</>);
  const all = rows.reduce((a, r) => ({ c: a.c + r.correct, t: a.t + r.total, e: a.e + r.confidentWrong }), { c: 0, t: 0, e: 0 }), first = workFirst(rows);
  const top = cal?.[2], sure = top && top.n >= 5 ? Math.round(top.right / top.n * 100) : null;
  return (<div className="cols" style={{ "--a": "7fr", "--b": "5fr" }}><section><Title m={44} x={84}>{t("Progress")}</Title>
    <p className="N" style={{ fontSize: "1.375rem", letterSpacing: ".06em", marginTop: 10 }}>{[tn(all.t, "{n} answer", "{n} answers"), t("{share} correct", { share: all.t ? pc(all.c, all.t) : "–" }), tn(all.e, "{n} confident error", "{n} confident errors")].join(" · ")}</p>
    <Heatmap analysis={analysis} />
    {analysis.syllabus && <Refile onFiled={s.retry} />}
    {mistakes.length > 0 && <><h2 className="lab acc" style={{ marginTop: 30 }}>{t("Your mistake tags")}</h2><ul className="rule">{mistakes.map(m => <li key={m.topic}><strong>{m.topic}</strong>: {mistakeLine(m.mistakes)}</li>)}</ul></>}
    <p className="tiny" style={{ marginTop: 10 }}>{t("A topic is secure only after correct, independent answers on a later day.")}</p></section>
    <aside style={{ paddingTop: 36 }}>{first.length > 0 && <><h2 className="lab acc">{t("Work on these first")}</h2><ol className="work rule" style={{ marginTop: 6 }}>{first.map((r, i) => <li key={r.topic}><div className="N">{i + 1}&nbsp; {r.topic}</div><div>{t("{share} right in {answers}", { share: pc(r.correct, r.total), answers: tn(r.total, "{n} answer", "{n} answers") })}{r.confidentWrong ? `; ${tn(r.confidentWrong, "{n} confident error", "{n} confident errors")}` : ""}.</div></li>)}</ol></>}
      <h2 className="lab acc" style={{ marginTop: 30 }}>{t("Certainty and accuracy")}</h2>
      <div className="cal">{(cal || []).map(c => <div key={c.level}><Ring pct={c.n ? Math.round(c.right / c.n * 100) : 0}><div className="N">{c.n ? <Count n={Math.round(c.right / c.n * 100)} format={v => Math.round(v) + "%"} /> : "–"}</div></Ring><div className="small">{[t("Guessing"), t("Fairly sure"), t("Certain")][c.level - 1]}</div><div className="tiny">{c.n ? t("{right} of {n}", { right: c.right, n: c.n }) : t("no answers")}</div></div>)}</div>
      <p className="small" style={{ marginTop: 10 }}>{sure == null ? t("Five or more answers at the “Certain” level are needed before this can be read fairly.") : sure >= 80 ? t("When you say “Certain”, you are right {sure}% of the time. That matches what “Certain” should mean.", { sure: sure }) : t("When you say “Certain”, you are right {sure}% of the time. “Certain” should mean more than four in five, so slow down on answers that only feel sure.", { sure: sure })}{" "}{t("These figures are calculated from your own answers.")}</p>
      {conf?.stated > 0 && <p className="small" style={{ marginTop: 10 }} data-confidence>{confidenceLine(conf)}</p>}</aside></div>);
}

export default Progress;
