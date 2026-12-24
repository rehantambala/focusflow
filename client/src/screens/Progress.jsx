import { useEffect, useId, useRef, useState } from "react";
import { api, session } from "../lib/api.js";
import { refileAll, subscribe } from "../lib/refile.js";
import { said, t, tn } from "../lib/i18n.js";
import { useAsync, useGround } from "../lib/hooks.js";
import { Fail } from "../ui/parts.jsx";
import { mistakeLine, confidenceLine, fmt } from "../lib/session.js";
import { percent, sectionCells, share, tally, weakestFirst } from "../lib/heat.js";
import Heatmap from "../ui/Heatmap.jsx";
import { Title, Failed, Load, CountUp, GrowBar, Stagger, StubButton, TicketCard } from "../ui/shellkit.jsx";

/* ---------- Progress: one screen, laid out by what the learner's exam provides. Every figure comes from the API. ---------- */
function Refile({ onFiled }) {
  const [s, set] = useState({}); useEffect(() => subscribe(set), []);
  return (<div style={{ marginTop: 14 }}><button type="button" className="lk" disabled={s.running} onClick={() => refileAll().then(n => n && onFiled())}>{s.running ? t("Filing upload {n} of {total}", { n: Math.min(s.done + 1, s.total), total: s.total }) : t("File cards under the syllabus")}</button>
    <p className="small" role="status">{s.running || s.filed == null ? "" : [s.error, s.of ? t("{n} of {m} cards filed.", { n: s.filed, m: s.of }) : s.failed || s.error ? "" : t("No further cards could be filed."),
      s.failed ? tn(s.failed, "{n} upload could not be filed.", "{n} uploads could not be filed.") : "", s.exhausted ? t("Today’s allowance for the study agents is used up, so filing stopped.") : ""].filter(Boolean).join(" ")}</p></div>);
}
// Each exam has its own ground by day. The evening colours are the same for all, by design.
const GROUND = { JEE_MAIN: "crimson", NEET: "teal", GATE: "cream", generic: "amber" };
const pc = (c, n) => percent(n ? c / n : null), answers = n => tn(n, "{n} answer", "{n} answers");
const marks = v => fmt(Math.round(v * 1e2) / 1e2);

// The paper's sections as one strip. Each is as wide as its marks, or all are equal where a section's marks are not published.
const strip = (exam, analysis) => { const list = sectionCells(exam.sections, analysis), sized = list.every(s => typeof s.marks === "number"), most = sized ? Math.max(...list.map(s => s.marks)) : 1;
  return (<section className="pg-wide" key="strip"><h2 className="lab acc">{t("The paper, section by section")}</h2>
    <ul className="pg-strip">{list.map(s => { const sum = s.cells && tally(s.cells), w = sized ? s.marks : 1; return (<li key={s.name} style={{ "--w": w, "--r": w / most }}>
      <b className="pg-name">{t(s.name)}</b>{sized && <span className="small">{tn(s.marks, "{n} mark", "{n} marks")}</span>}
      {sum ? <><GrowBar v={share(sum.correct, sum.attempts)} label={t(s.name)} /><span className="small">{sum.attempts ? `${pc(sum.correct, sum.attempts)} · ${t("{correct} of {answers} correct", { correct: sum.correct, answers: answers(sum.attempts) })}` : t("no answers yet")}</span></>
        : <span className="pg-none small">{t("not tracked yet")}</span>}</li>); })}</ul></section>); };

const hero = (exam, mock) => (<div className={mock ? "pg-a" : "pg-wide"} key="hero"><TicketCard aria-label={t("Latest mock test")} stub={exam.totalMarks == null ? null : <><h2 className="lab">{t("Paper total")}</h2><div className="N pg-big">{exam.totalMarks}</div><div>{t("marks")}</div></>}>
  <h2 className="lab">{t("Latest mock test")}</h2>
  {mock ? <><div className="big"><CountUp n={mock.netMarks} format={marks} /></div><div className="tp">{t("of {max} marks", { max: marks(mock.maxMarks) })}</div><p className="small">{t("practice marks, not a prediction")}</p></>
    : <><p className="sub">{t("A mock test fills this in with your marks.")}</p><a className="lk" href="#app/practice">{t("Go to Practice")}</a></>}</TicketCard></div>);

const lost = mock => (<section className="pg-b" key="lost"><h2 className="lab acc">{t("Where marks are lost")}</h2>
  <dl className="pg-lost rule"><div><dt>{t("Wrong answers")}</dt><dd className="N pg-big">{mock.wrong}</dd></div><div><dt>{t("Not attempted")}</dt><dd className="N pg-big">{mock.unattempted}</dd></div></dl>
  <p className="small">{t("Counted in your latest mock test.")}</p></section>);

// The chapters shown before the learner asks for the rest.
const WEAKEST_SHOWN = 8;
// Rows shown on request rise in turn, by the rule in style.css; the rows already there do not move. `style` carries the screen's entrance.
export function Weakest({ list, style }) {
  const [open, setOpen] = useState(false), id = useId(), shown = open ? list : list.slice(0, WEAKEST_SHOWN);
  return (<section className="pg-a" style={style}><h2 className="lab acc">{t("Weakest first")}</h2>
    <ol className="pg-list rule" id={id}>{shown.map((c, i) => (<li key={c.id} className={i < WEAKEST_SHOWN ? undefined : "pg-new"} style={i < WEAKEST_SHOWN ? undefined : { "--n": i - WEAKEST_SHOWN }}><div className="pg-line"><span className="pg-what"><b className="pg-name">{c.title}</b>{i < 3 && <span className="fl">{t("Revise first")}</span>}</span><span className="N pg-pc">{percent(c.accuracy)}</span></div>
      <GrowBar v={share(c.accuracy, 1)} label={c.title} />
      <span className="small">{t("{correct} of {answers} correct", { correct: c.correct, answers: answers(c.attempts) })}{c.confidentErrors ? `; ${tn(c.confidentErrors, "{n} confident error", "{n} confident errors")}` : ""}</span></li>))}</ol>
    {list.length > WEAKEST_SHOWN && <button type="button" className="lk" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{t(open ? "Show fewer" : "Show all {n} chapters", { n: list.length })}</button>}
    <StubButton href="#app/practice">{t("Practise the weakest chapters")}</StubButton>
    <p className="tiny">{t("A topic is secure only after correct, independent answers on a later day.")}</p></section>);
}

const certainty = (cal, conf) => { const top = cal[2], sure = top && top.n >= 5 ? Math.round(share(top.right, top.n)) : null, names = [t("Guessing"), t("Fairly sure"), t("Certain")];
  return (<section className="pg-b" key="sure"><h2 className="lab acc">{t("How sure you were, and how right")}</h2>
    <ul className="pg-list rule">{cal.map(c => (<li key={c.level}><div className="pg-line"><b className="pg-name">{names[c.level - 1]}</b><span className="N pg-pc">{pc(c.right, c.n)}</span></div>
      <GrowBar v={share(c.right, c.n)} label={names[c.level - 1]} /><span className="small">{c.n ? t("{correct} of {answers} correct", { correct: c.right, answers: answers(c.n) }) : t("no answers")}</span></li>))}</ul>
    <p className="small">{sure == null ? t("Five or more answers at the “Certain” level are needed before this can be read fairly.") : sure >= 80 ? t("When you say “Certain”, you are right {sure}% of the time. That matches what “Certain” should mean.", { sure }) : t("When you say “Certain”, you are right {sure}% of the time. “Certain” should mean more than four in five, so slow down on answers that only feel sure.", { sure })}{" "}{t("These figures are calculated from your own answers.")}</p>
    {conf?.stated > 0 && <p className="small" data-confidence>{confidenceLine(conf)}</p>}</section>); };

// The screen for one set of answers from the API. The one entrance is the Stagger; a refresh keeps the screen in place, so it is not played again.
export function View({ data: [rows, cal, conf, analysis, mistakes, summary], retry }) {
  const { exam, latestMock: mock, failed } = summary, rule = session.user()?.scoring, all = rows.reduce((a, r) => ({ c: a.c + r.correct, t: a.t + r.total, e: a.e + r.confidentWrong }), { c: 0, t: 0, e: 0 });
  const paper = exam && (exam.totalMarks != null || exam.sections.length > 0), none = !rows.length && !mock, weak = weakestFirst(analysis), name = exam?.name || rule?.label;
  const top = (<header className="pg-wide" key="top"><Title m={44} x={84}>{t("Progress")}</Title>{name && <h2 className="H pg-exam">{t(name)}</h2>}
    {rule && <p className="small pg-rule">{said(rule.line)}{rule.provisional && <> <span className="fl">{t("provisional pattern")}</span></>}</p>}
    {!none && rows.length > 0 && <p className="N pg-sum">{[answers(all.t), t("{share} correct", { share: pc(all.c, all.t) }), tn(all.e, "{n} confident error", "{n} confident errors")].join(" · ")}</p>}
    {failed && <Fail m={failed} retry={retry} />}</header>);
  const map = (<section className="pg-wide" key="map"><Heatmap analysis={analysis} />{analysis.syllabus && <Refile onFiled={retry} />}
    {mistakes.length > 0 && <><h2 className="lab acc">{t("Your mistake tags")}</h2><ul className="rule">{mistakes.map(m => <li key={m.topic}><strong>{m.topic}</strong>: {mistakeLine(m.mistakes)}</li>)}</ul></>}</section>);
  if (none) return (<Stagger className="pg" data-exam={exam?.key}>{top}
    <section className="pg-wide" key="none"><h2 className="lab acc">{t("No practice evidence yet.")}</h2><p className="sub">{t("Finish a session or a mock test and your results appear here, by topic.")}</p></section>
    {paper && <p className="pg-wide pg-next" key="n1">{t("Your latest mock test, in marks")}</p>}
    <p className="pg-wide pg-next" key="n2">{t("Your chapters, the weakest first")}</p><p className="pg-wide pg-next" key="n3">{t("How sure you were, and how right")}</p>
    <div className="pg-wide" key="go"><StubButton href="#app/practice">{t("Go to Practice")}</StubButton></div>{map}</Stagger>);
  return (<Stagger className="pg" data-exam={exam?.key}>{top}{paper && hero(exam, mock)}{paper && mock && lost(mock)}{exam?.sections.length > 0 && strip(exam, analysis)}{weak.length > 0 && <Weakest key="chapters" list={weak} />}{certainty(cal || [], conf)}{map}</Stagger>);
}

function Progress() {
  const s = useAsync(() => Promise.all([api("/progress"), api("/calibration"), api("/confidence"), api("/analysis"), api("/mistakes/topics").catch(() => []), api("/progress/exam").catch(e => ({ failed: e.message }))]), []);
  const kept = useRef(null), data = s.data || (s.error ? null : kept.current); useEffect(() => { if (s.data) kept.current = s.data; }, [s.data]);
  useGround(GROUND[data?.[5].exam?.key || session.user()?.scoring?.id]);
  if (s.error) return <Failed title={t("Progress")} s={s} />;
  return data ? <View data={data} retry={s.retry} /> : <Load>{t("Loading evidence…")}</Load>;
}

export default Progress;
