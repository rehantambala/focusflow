import { t, tn } from "../lib/i18n.js";
import { ENOUGH, STEPS, groups, hasAnswers, level, percent } from "../lib/heat.js";

const answers = c => (c.attempts ? t("{correct} of {answers} correct", { correct: c.correct, answers: tn(c.attempts, "{n} answer", "{n} answers") }) : t("no answers yet"));

// Accuracy by chapter from the Analyst, recent answers counting for more. The number is in every cell, and the same figures are a table below.
export default function Heatmap({ analysis }) {
  const all = groups(analysis), head = <h2 className="lab">{analysis?.syllabus ? t("Accuracy by chapter") : t("Accuracy by topic")}</h2>;
  if (!hasAnswers(analysis)) return (<div className="hm" data-heat="empty" style={{ marginTop: 18, maxWidth: 560 }}>{head}
    <p className="small">{t("No answers yet. Each answer in a study session or a mock test adds to this map.")}</p></div>);
  return (<div className="hm heat" style={{ marginTop: 18 }}>{head}
    {all.map(g => <section key={g.id} aria-label={t(g.name)}><h3 className="lab heat-subject">{t(g.name)}</h3>
      <ul className="heat-grid">{g.cells.map((c, i) => <li key={c.id} className={"cell l" + (c.attempts >= ENOUGH ? level(c.accuracy) : 0)} style={{ "--r": Math.floor(i / 3) }}><b className="N">{c.attempts && c.attempts < ENOUGH ? "–" : percent(c.accuracy)}</b><span>{c.title}</span>{c.attempts > 0 && c.attempts < ENOUGH && <span>{t("Too early to judge")}</span>}<span className="sr">: {answers(c)}</span></li>)}</ul></section>)}
    <ul className="heat-key" aria-label={t("Key")}>{STEPS.map(([n, l]) => <li key={n}><i className={"l" + n} />{t(l)}</li>)}</ul>
    <p className="tiny">{t("A recent answer counts for more than an old one: half as much after each fortnight. That is our own choice, not a measured figure.")}</p>
    <details><summary className="lk">{t("View as a table")}</summary>
      <div className="heat-scroll" tabIndex={0} role="region" aria-label={t("Accuracy table")}><table><thead><tr><th scope="col">{analysis.syllabus ? t("Chapter") : t("Topic")}</th><th scope="col">{t("Answers")}</th><th scope="col">{t("Correct")}</th><th scope="col">{t("Accuracy")}</th><th scope="col">{t("Confident errors")}</th></tr></thead>
        {all.map(g => <tbody key={g.id}><tr><th scope="rowgroup" colSpan={5}>{t(g.name)}</th></tr>{g.cells.map(c => <tr key={c.id}><th scope="row">{c.title}</th><td>{c.attempts}</td><td>{c.correct}</td><td>{percent(c.accuracy)}</td><td>{c.confidentErrors}</td></tr>)}</tbody>)}</table></div></details></div>);
}
