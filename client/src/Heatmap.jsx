import { t } from "./i18n.js";
import { STEPS, groups, level, percent } from "./heat.js";
import { plural } from "./ui.jsx";

const answers = c => (c.attempts ? t("{correct} of {answers} correct", { correct: c.correct, answers: plural(c.attempts, t("answer"), t("answers")) }) : t("no answers yet"));

// Accuracy by chapter from the Analyst, recent answers counting for more. The number is in every cell, and the same figures are a table below.
export default function Heatmap({ analysis }) {
  const all = groups(analysis);
  if (!all.length) return null;
  return (<div className="hm heat" style={{ marginTop: 18 }}><h2 className="lab">{analysis.syllabus ? t("Accuracy by chapter") : t("Accuracy by topic")}</h2>
    {all.map(g => <section key={g.id} aria-label={g.name}><h3 className="lab heat-subject">{g.name}</h3>
      <ul className="heat-grid">{g.cells.map((c, i) => <li key={c.id} className={"cell l" + level(c.accuracy)} style={{ "--r": Math.floor(i / 3) }}><b className="N">{percent(c.accuracy)}</b><span>{c.title}</span><span className="sr">: {answers(c)}</span></li>)}</ul></section>)}
    <ul className="heat-key" aria-label={t("Key")}>{STEPS.map(([n, l]) => <li key={n}><i className={"l" + n} />{l}</li>)}</ul>
    <p className="tiny">{t("A recent answer counts for more than an old one: half as much after each fortnight. That is our own choice, not a measured figure.")}</p>
    <details><summary className="lk">{t("View as a table")}</summary>
      <div className="heat-scroll" tabIndex={0} role="region" aria-label={t("Accuracy table")}><table><thead><tr><th scope="col">{analysis.syllabus ? t("Chapter") : t("Topic")}</th><th scope="col">{t("Answers")}</th><th scope="col">{t("Correct")}</th><th scope="col">{t("Accuracy")}</th><th scope="col">{t("Confident errors")}</th></tr></thead>
        {all.map(g => <tbody key={g.id}><tr><th scope="rowgroup" colSpan={5}>{g.name}</th></tr>{g.cells.map(c => <tr key={c.id}><th scope="row">{c.title}</th><td>{c.attempts}</td><td>{c.correct}</td><td>{percent(c.accuracy)}</td><td>{c.confidentErrors}</td></tr>)}</tbody>)}</table></div></details></div>);
}
