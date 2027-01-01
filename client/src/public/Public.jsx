// The one layout of the public pages: the bar, the title, the date, the contents and the text, then the foot. It is open to everyone, signed in or not.
import { useEffect, useLayoutEffect } from "react"; import { session } from "../lib/api.js"; import { t } from "../lib/i18n.js"; import { fullDate } from "../lib/dates.js"; import { leaving, manualScroll } from "../lib/nav.js"; import { HOSTS, OWNER } from "../lib/owner.js";
import { Screen } from "../ui/screen.jsx"; import { Rich } from "../ui/ui.jsx"; import Foot from "../ui/Foot.jsx"; import { PAGES } from "./pages.js";
import { ruleLine } from "../lib/examrules.js"; import { useOpenExams } from "../lib/openexams.js"; import { Fail } from "../ui/parts.jsx"; import { PROBLEM } from "../landing/problem.js"; import { STEPS } from "../landing/story.js"; import { MADE } from "../lib/made.js"; import { CERTAINTY, MARKS, signed } from "../lib/session.js";

const to = (href, words) => <a href={href}>{words}</a>;
const parts = () => ({ name: OWNER.name, email: to(`mailto:${OWNER.email}`, OWNER.email), server: HOSTS.server.company, files: HOSTS.files.company, database: HOSTS.database.company, serverRegion: HOSTS.server.region, filesRegion: HOSTS.files.region, databaseRegion: HOSTS.database.region,
  privacy: to("#privacy", t("Privacy")), terms: to("#terms", t("Terms")), file: to("/.well-known/security.txt", "/.well-known/security.txt") });
const Words = ({ k }) => <Rich text={t(k)} parts={parts()} />;
// The parts that are drawn from the same data as the rest of the app.
const Keys = ({ list }) => <ul className="kp">{list.map(x => <li key={x}>{t(x)}</li>)}</ul>;
const DRAWN = {
  problem: () => <dl className="pub-d">{PROBLEM.map(([head, why, does]) => <div key={head}><dt>{t(head)}</dt><dd>{t(why)} {t(does)}</dd></div>)}</dl>,
  steps: () => <ol className="kp">{STEPS.map(([k, head, text]) => <li key={k}><b>{t(head)}</b> {t(text)}</li>)}</ol>,
  made: () => <Keys list={MADE} />,
  exams: function Exams() { const { rows, failed, retry } = useOpenExams(); if (!rows) return failed ? <Fail m={t("The exams could not be read.")} retry={retry} /> : <p role="status">{t("Loading…")}</p>;
    return <ul className="kp">{rows.map(r => <li key={r.exam}><b>{t(r.exam)}.</b> {ruleLine(r)}</li>)}</ul>; },
  marks: () => <ul className="kp">{CERTAINTY.map(({ level, label }) => <li key={level}>{t("{level}: {right} if right, {wrong} if wrong.", { level: t(label), right: signed(MARKS[level][0]), wrong: signed(MARKS[level][1]) })}</li>)}</ul>,
};
const Block = ({ b }) => { if (b.show) { const Part = DRAWN[b.show]; return <Part />; } return Array.isArray(b) ? <ul className="kp">{b.map(x => <li key={x}><Words k={x} /></li>)}</ul> : <p><Words k={b} /></p>; };

export default function Public({ page }) {
  const p = PAGES[page], u = session.user();
  useEffect(() => { document.title = `${t(p.title)} · FocusFlow`; });
  // Where a page was left is kept by nav.js. An address with a section in it, opened directly, begins at that section.
  useEffect(() => { manualScroll(true); document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ block: "start", behavior: "instant" }); return () => manualScroll(false); }, []);
  useLayoutEffect(() => { document.documentElement.dataset.text = localStorage.getItem("ff.text") || ""; document.documentElement.dataset.motion = localStorage.getItem("ff.motion") || ""; }, []);
  return (<div className="app pub" data-ground="paper" data-script={["Hindi", "Telugu"].includes(u?.language) ? "indic" : undefined}><a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById("main").focus(); }}>{t("Skip to content")}</a>
    <header className="nbar shell" data-ground="paper"><a className="tk" href={u ? "#app/today" : "#"}>{u ? t("Today") : t("Home")}</a><a className="brand" href={u ? "#app/today" : "#"}>FocusFlow</a><span className="nbar-r">{!u && <a className="tk out" href="#signin">{t("Sign in")}</a>}</span></header>
    <main id="main" className="page" tabIndex={-1}><Screen title={t(p.title)} size="small" note={t(p.note)}><div className="pub-g" onClickCapture={e => e.target.closest?.(`a[href^="#${page}/"]`) && leaving()}>
      <div className="pub-l"><p>{t("Last updated: {date}", { date: fullDate(p.updated) })}</p><nav aria-labelledby="pub-c"><h2 className="ser" id="pub-c">{t("On this page")}</h2><ul>{p.sections.map(([id, head]) => <li key={id}><a className="lk" href={`#${page}/${id}`}>{t(head)}</a></li>)}</ul></nav></div>
      <article className="box pub-t">{p.counts && <p className="pub-k">{t(p.counts)}</p>}{p.sections.map(([id, head, ...blocks]) => <section key={id}><h2 className="ser" id={`${page}/${id}`} tabIndex={-1}>{t(head)}</h2>{blocks.map((b, i) => <Block key={i} b={b} />)}</section>)}</article></div></Screen></main>
    <Foot /></div>);
}
