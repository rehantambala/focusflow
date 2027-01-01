// What a session showed, as the server reads it from the stored answers: three lines with the one next step, and every item with its verdict.
import { useAsync } from "../lib/hooks.js"; import { api } from "../lib/api.js"; import { list, t, tn } from "../lib/i18n.js"; import { returnLine, wordsOf } from "../lib/notebook.js"; import { Fail } from "./parts.jsx"; import { Go } from "./screen.jsx"; import Md from "./Md.jsx";

const VERDICT = { right: "Right", partly: "Partly right", wrong: "Wrong" }, BY = { app: "Marked by the app.", model: "Marked by the model.", you: "You marked this yourself." }, SURE = ["You did not say how sure you were.", "You were guessing.", "You were fairly sure.", "You were certain."];
const GRADE = ["Again", "Hard", "Good", "Easy"];
export const useOutcome = (attempt, ready) => useAsync(() => (attempt && ready ? api(`/results/${attempt}`) : Promise.resolve(null)), [attempt, ready]);
// The next step: one sentence and one button, by what is due.
const STEP = { mistakes: [n => tn(n, "{n} mistake is due again.", "{n} mistakes are due again."), "Try them again", "#app/session?new=1&only=mistakes"], cards: [n => tn(n, "{n} card is due.", "{n} cards are due."), "Review due cards", "#app/session?new=1&minutes=25&mode=recall"],
  questions: [n => tn(n, "{n} question is not seen yet.", "{n} questions are not seen yet."), "Practise new questions", "#app/session?new=1&minutes=25&mode=mixed"], book: [() => t("What you missed is in your mistake book, until its day comes."), "Open the mistake book", "#app/notebook"], rest: [() => t("Nothing more is due. You can stop here."), "Return to Today", "#app/today"] };
const topics = rows => list(rows.map(x => x.topic));
export function Lines({ d, back }) {
  const [say, button, href] = STEP[d.next.do] || STEP.rest;
  return (<><dl className="oc-l"><div><dt>{t("Went well")}</dt><dd>{d.well.length ? topics(d.well) : d.early.length ? t("Too early to judge: fewer than three answers to a topic.") : t("No topic is at four in five yet.")}</dd></div>
    <div><dt>{t("To work on")}</dt><dd>{d.work.length ? topics(d.work) : d.early.length && !d.well.length ? t("Too early to judge: fewer than three answers to a topic.") : t("No topic is below four in five.")}</dd></div><div><dt>{t("Next step")}</dt><dd>{say(d.next.n)}</dd></div></dl>
    <div className="row"><Go href={href}>{t(button)}</Go>{href !== back.href && <a className="lk" href={back.href}>{back.words}</a>}</div></>);
}
const Row = ({ x, n }) => { const card = x.kind === "recall", own = card ? x.typed : wordsOf(x, x.chosen), right = card ? x.answer : wordsOf(x, x.answer);
  return (<li data-v={x.verdict}><span className="oc-n" aria-hidden="true">{n}</span><div><p className="oc-v"><b>{t(VERDICT[x.verdict])}</b> <span>{x.topic}</span></p><h3><Md inline>{x.q}</Md></h3>
    <dl><div><dt>{t("Your answer")}</dt><dd>{own ? <Md inline>{String(own)}</Md> : t("Not typed")}</dd></div>{x.verdict !== "right" || card ? <div><dt>{t("Correct answer")}</dt><dd><Md inline>{String(right)}</Md></dd></div> : null}{x.missing && <div><dt>{t("What was missing")}</dt><dd>{x.missing}</dd></div>}</dl>
    <p className="small">{t(BY[x.by])} {t(SURE[x.level])}{x.grade !== undefined && ` ${t("Your grade: {grade}.", { grade: t(GRADE[x.grade]) })}`}{x.suggested !== undefined && x.grade !== undefined && x.suggested !== x.grade && ` ${t("Suggested: {grade}.", { grade: t(GRADE[x.suggested]) })}`} {x.returnsAt ? returnLine(x.returnsAt) : t("No date is set for it.")}</p></div></li>); };
export function Items({ s }) {
  if (s.error) return <section className="box"><Fail m={t("The list of your answers could not be loaded.")} retry={s.retry} /></section>;
  if (!s.data?.items.length) return null;
  return (<section className="box"><h2 className="ser">{t("Every answer, wrong and sure first")}</h2><ol className="oc">{s.data.items.map((x, i) => <Row key={i} x={x} n={i + 1} />)}</ol></section>);
}
