import { useEffect, useId, useRef, useState } from "react";
import { api, session } from "../lib/api.js";
import { refileAll, subscribe } from "../lib/refile.js";
import { said, t, tn } from "../lib/i18n.js";
import { useAsync, useGround } from "../lib/hooks.js";
import { Fail } from "../ui/parts.jsx";
import { examFlag } from "../lib/dates.js"; import { useNow, viewNow } from "../lib/now.js"; import { Spark, WeekBars } from "../ui/charts.jsx"; import { Box, Chip, Go, Known, Screen, Stats } from "../ui/screen.jsx"; import { THICK, px } from "../ui/study.jsx";
import { mistakeLine, confidenceLine, fmt, signed } from "../lib/session.js";
import { ENOUGH, percent, sectionCells, share, tally, weakestFirst } from "../lib/heat.js";
import Heatmap from "../ui/Heatmap.jsx"; import StateCard from "../ui/StateCard.jsx"; import { Ticket } from "../ui/ui.jsx";
import { Failed, Load, CountUp, GrowBar, Stagger } from "../ui/shellkit.jsx";

/* ---------- Progress: one screen, laid out by what the learner's exam provides. Every figure comes from the API. ---------- */
function Refile({ onFiled }) {
  const [s, set] = useState({}); useEffect(() => subscribe(set), []);
  return (<div style={{ marginTop: 14 }}><button type="button" className="lk" disabled={s.running} onClick={() => refileAll().then(n => n && onFiled())}>{s.running ? t("Filing upload {n} of {total}", { n: Math.min(s.done + 1, s.total), total: s.total }) : t("File cards under the syllabus")}</button>
    <p className="small" role="status">{s.running || s.filed == null ? "" : [s.error, s.of ? t("{n} of {m} cards filed.", { n: s.filed, m: s.of }) : s.failed || s.error ? "" : t("No further cards could be filed."),
      s.failed ? tn(s.failed, "{n} upload could not be filed.", "{n} uploads could not be filed.") : "", s.exhausted ? t("Today’s allowance for the study agents is used up, so filing stopped.") : ""].filter(Boolean).join(" ")}</p></div>);
}
const pc = (c, n) => percent(n ? c / n : null), answers = n => tn(n, "{n} answer", "{n} answers");
const marks = v => fmt(Math.round(v * 1e2) / 1e2);

// The paper's sections as one strip. Each is as wide as its marks, or all are equal where a section's marks are not published.
const strip = (exam, analysis) => { const list = sectionCells(exam.sections, analysis), sized = list.every(s => typeof s.marks === "number"), most = sized ? Math.max(...list.map(s => s.marks)) : 1;
  return (<section className="pg-wide box" key="strip"><h2 className="lab acc">{t("The paper, section by section")}</h2>
    <ul className="pg-strip">{list.map(s => { const sum = s.cells && tally(s.cells), w = sized ? s.marks : 1; return (<li key={s.name} style={{ "--w": w, "--r": w / most }}>
      <b className="pg-name">{t(s.name)}</b>{sized && <span className="small">{tn(s.marks, "{n} mark", "{n} marks")}</span>}
      {sum ? <><GrowBar v={share(sum.correct, sum.attempts)} label={t(s.name)} /><span className="small">{sum.attempts ? `${pc(sum.correct, sum.attempts)} · ${t("{correct} of {answers} correct", { correct: sum.correct, answers: answers(sum.attempts) })}` : t("no answers yet")}</span></>
        : <span className="pg-none small">{t("not tracked yet")}</span>}</li>); })}</ul></section>); };

const hero = (exam, mock, second) => (<section className="box pg-b pg-mock" key="hero"><h2 className="lab">{t("Latest mock test")}</h2>
  {mock ? <><p className="pg-net"><b className="cap"><CountUp n={mock.netMarks} format={marks} /></b> <span className="ser">{t("of {max} marks", { max: marks(mock.maxMarks) })}</span></p><p>{t("practice marks, not a prediction")}</p>
    <h3>{t("Where marks are lost")}</h3><dl className="pg-lost"><div><dt>{t("Wrong answers")}</dt><dd className="N pg-big">{mock.wrong}</dd></div><div><dt>{t("Not attempted")}</dt><dd className="N pg-big">{mock.unattempted}</dd></div></dl></>
    : <><p>{t("A mock test fills this in with your marks.")}</p><a className="lk" href="#app/practice">{t("Go to Practice")}</a></>}{exam.totalMarks != null && <p>{t("Paper total")}: <b>{exam.totalMarks}</b> {t("marks")}</p>}{mock && <div className="row"><Go tone={second ? "out" : ""} href="#app/test">{t("Take the next one")}</Go></div>}</section>);

// The chapters shown before the learner asks for the rest.
const WEAKEST_SHOWN = 8;
// Rows shown on request rise in turn, by the rule in style.css; the rows already there do not move. `style` carries the screen's entrance.
export function Weakest({ list, style }) {
  const [open, setOpen] = useState(false), id = useId(), shown = open ? list : list.slice(0, WEAKEST_SHOWN);
  return (<section className="pg-wide box" style={style}><h2 className="lab acc">{t("Weakest first")}</h2>
    <ol className="pg-list rule" id={id}>{shown.map((c, i) => (<li key={c.id} className={i < WEAKEST_SHOWN ? undefined : "pg-new"} style={i < WEAKEST_SHOWN ? undefined : { "--n": i - WEAKEST_SHOWN }}><div className="pg-line"><span className="pg-what"><b className="pg-name">{c.title}</b>{i < 3 && c.attempts >= ENOUGH && <span className="fl">{t("Revise first")}</span>}</span>{c.attempts >= ENOUGH ? <span className="N pg-pc">{percent(c.accuracy)}</span> : <span className="small">{t("Too early to judge")}</span>}</div>
      {c.attempts >= ENOUGH && <GrowBar v={share(c.accuracy, 1)} label={c.title} />}
      <span className="small">{t("{correct} of {answers} correct", { correct: c.correct, answers: answers(c.attempts) })}{c.confidentErrors ? `; ${tn(c.confidentErrors, "{n} confident error", "{n} confident errors")}` : ""}</span></li>))}</ol>
    {list.length > WEAKEST_SHOWN && <button type="button" className="lk" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{t(open ? "Show fewer" : "Show all {n} chapters", { n: list.length })}</button>}
    <Ticket href="#app/practice">{t("Practise the weakest chapters")}</Ticket>
    <p className="tiny">{t("A topic is secure only after correct, independent answers on a later day.")}</p></section>);
}

const certainty = (cal, conf, alone) => { const top = cal[2], sure = top && top.n >= 5 ? Math.round(share(top.right, top.n)) : null, names = [t("Guessing"), t("Fairly sure"), t("Certain")];
  return (<section className={`${alone ? "pg-wide" : "pg-a"} box`} key="sure"><h2 className="lab">{t("When you say you are sure")}</h2>
    <p>{sure == null ? t("Five or more answers at the “Certain” level are needed before this can be read fairly.") : sure >= 80 ? t("When you say “Certain”, you are right {sure}% of the time. That matches what “Certain” should mean.", { sure }) : t("When you say “Certain”, you are right {sure}% of the time. “Certain” should mean more than four in five, so slow down on answers that only feel sure.", { sure })}{top?.n > top?.right && ` ${t("Being certain and wrong is the number to bring down first.")}`}</p>
    <ul className="sures">{cal.map(c => <li key={c.level} className="sure" style={px(THICK[c.level])}><span className="pg-line"><b>{names[c.level - 1]}</b><span>{c.n ? t("{right} of {n} right", { right: c.right, n: c.n }) : t("no answers yet")}</span></span></li>)}</ul>
    {conf?.stated > 0 && <p data-confidence>{confidenceLine(conf)}</p>}</section>); };

const figures = (runs, cal) => { const top = cal[2]; return (<Stats items={[...(runs ? [{ value: signed(runs.week.marks), label: t("marks this week") }] : []), ...(top?.n ? [{ value: pc(top.right, top.n), label: t("right when certain ({right} of {n})", { right: top.right, n: top.n }) }, { value: top.n - top.right, label: t("certain and wrong, to bring down") }] : [])]} />); };
const trend = runs => (<Box key="trend" title={t("Marks per session, as a share of the possible marks")}><p>{t("A wrong answer you were sure about costs marks, so a session can score below zero.")}</p><Spark sessions={runs.sessions} /></Box>);
const time = (week, alone) => (<Box key="time" className={alone ? "pg-wide" : undefined} title={t("Time studied this week")}><p>{t("Minutes a day. The dashed line is your goal of {goal}.", { goal: week.goalMinutes })}{week.restDay !== "none" && ` ${week.restDay === "sunday" ? t("Sunday is your rest day.") : t("Saturday is your rest day.")}`}</p><WeekBars days={week.days} goal={week.goalMinutes} /></Box>);
const notebook = book => (<Box key="book" className="pg-wide" title={t("Mistake book")}><p>{tn(book.open, "{n} mistake is open.", "{n} mistakes are open.")} {t("{n} cleared this week.", { n: book.clearedThisWeek })} {t("A mistake is cleared when you get it right twice in a row.")}</p><div className="row"><a className="lk" href="#app/notebook">{t("Open the mistake book")}</a></div></Box>);

// How much was counted, and who marked it.
const marksOf = c => (<Box key="marks" className="pg-wide" title={t("What was counted")}><Stats items={[{ value: c.questions.n, label: t("answers to questions, {right} right", { right: c.questions.right }) }, { value: c.cards.n, label: t("answers to cards, {right} right", { right: c.cards.right }) }, { value: c.app.n, label: t("marked by the app or the model, {right} right", { right: c.app.right }) }, { value: c.you.n, label: t("marked by you, {right} right", { right: c.you.right }) }]} />
  {c.you.n > 0 && <p className="small">{t("Your own marks are kept apart, because only you can know how strict they were.")}</p>}</Box>);
// The screen for one set of answers from the API. The one entrance is the Stagger; a refresh keeps the screen in place, so it is not played again.
export function View({ data: [rows, cal, conf, analysis, mistakes, summary, week, runs, book, counted], retry }) {
  const now = useNow(), { exam, latestMock: mock, failed } = summary, flag = examFlag(viewNow(session.user(), now).daysToExam), rule = session.user()?.scoring, all = rows.reduce((a, r) => ({ c: a.c + r.correct, t: a.t + r.total, e: a.e + r.confidentWrong }), { c: 0, t: 0, e: 0 });
  const paper = exam && (exam.totalMarks != null || exam.sections.length > 0), none = !rows.length && !mock, weak = weakestFirst(analysis), name = exam?.name || rule?.label;
  const top = (<header className="pg-wide" key="top">{name && <h2 className="H pg-exam">{t(name)}</h2>}
    {rule && <p className="small pg-rule">{said(rule.line)}{rule.provisional && <> <span className="fl">{t("provisional pattern")}</span></>}</p>}
    {!none && rows.length > 0 && <p className="N pg-sum">{all.t < ENOUGH ? t("It is too early to judge: there are fewer than three answers.") : [answers(all.t), t("{share} correct", { share: pc(all.c, all.t) }), tn(all.e, "{n} confident error", "{n} confident errors")].join(" · ")}</p>}
    {failed && <Fail m={failed} retry={retry} />}</header>);
  const map = (<section className="pg-wide box" key="map"><Heatmap analysis={analysis} />{analysis.syllabus && <Refile onFiled={retry} />}
    {mistakes.length > 0 && <><h2 className="lab acc">{t("Your mistake tags")}</h2><ul className="rule">{mistakes.map(m => <li key={m.topic}><strong>{m.topic}</strong>: {mistakeLine(m.mistakes)}</li>)}</ul></>}</section>);
  const framed = body => <><Screen title={t("Progress")} method="progress" note={t("Counted only from your own answers.")} chips={flag && <Chip>{flag}</Chip>}>{body}</Screen><Known topics={rows} title={t("What you know")} note={t("Each topic is marked by the share of your answers that were right. The bare letters are still to learn.")} /></>;
  if (none) return (<><StateCard key="none" on="progress" title={t("Nothing to show yet")} line={t("Progress is counted from your answers.")} text={t("Finish a session or a mock test and your results appear here, by topic.")} action={<Go className="big" href="#app/practice">{t("Go to Practice")}</Go>} />
    <div className="part"><Stagger className="pg" data-exam={exam?.key}>{top}{map}</Stagger></div></>);
  return framed(<Stagger className="pg" data-exam={exam?.key}>{top}{counted && counted.questions.n + counted.cards.n > 0 && marksOf(counted)}{certainty(cal || [], conf, !paper)}{paper && hero(exam, mock, weak.length > 0)}{(runs?.sessions.length > 0 || cal?.[2]?.n > 0) && <div className="pg-wide" key="figures">{figures(runs, cal || [])}</div>}{exam?.sections.length > 0 && strip(exam, analysis)}{weak.length > 0 && <Weakest key="chapters" list={weak} />}
    {runs?.sessions.length > 0 && trend(runs)}{week && time(week, !runs?.sessions.length)}{book && notebook(book)}{map}</Stagger>);
}

function Progress() {
  const s = useAsync(() => Promise.all([api("/progress"), api("/calibration"), api("/confidence"), api("/analysis"), api("/mistakes/topics").catch(() => []), api("/progress/exam").catch(e => ({ failed: e.message })),
    api("/me/week").catch(() => null), api("/progress/sessions").catch(() => null), api("/mistakes?status=open").then(d => d.counts, () => null), api("/progress/marks").catch(() => null)]), []);
  const kept = useRef(null), data = s.data || (s.error ? null : kept.current); useEffect(() => { if (s.data) kept.current = s.data; }, [s.data]);
  useGround("paper");
  if (s.error) return <Failed s={s} />;
  return data ? <View data={data} retry={s.retry} /> : <Load>{t("Loading evidence…")}</Load>;
}

export default Progress;
