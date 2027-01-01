import { t, tn } from "../lib/i18n.js"; import { LENGTHS, sessionShape } from "../lib/session.js"; import { px } from "../ui/study.jsx"; import { Go, Screen } from "../ui/screen.jsx";
// How long today: the longer the session, the thicker the mark. A length begins it at once.
const BAND = { 10: 10, 15: 18, 25: 32, 40: 64 }, NOTE = { 10: "A short session", 15: "A medium session", 25: "Your usual session", 40: "Longer, with more mixed questions" }, keep = m => { try { localStorage.setItem("ff.minutes", m); } catch { /* asked again next time */ } };
export default function Length() {
  return (<Screen title={t("How long today?")} note={t("The session shortens to fit. Anything left over waits for another day, and nothing is counted as missed.")}><div className="two"><nav className="box" aria-label={t("Session length")}>{LENGTHS.map(m => { const sh = sessionShape(m);
      return <a key={m} className="sure" style={px(BAND[m])} href={`#app/session?minutes=${m}&mode=both`} onClick={() => keep(m)}><span>{t("{n} minutes", { n: m })}<small>{t("{note}: up to {cards} and {questions}", { note: t(NOTE[m]), cards: tn(sh.cards, "{n} card", "{n} cards"), questions: tn(sh.questions, "{n} question", "{n} questions") })}</small></span></a>; })}</nav>
    <section className="box"><h2 className="ser">{t("Little energy?")}</h2><p>{t("Cards due today only. Nothing is marked as missed.")}</p><div className="row"><Go href="#app/session?minutes=10&mode=recall" onClick={() => keep(10)}>{t("Review only")}</Go></div></section></div></Screen>);
}
