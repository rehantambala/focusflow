// The ten steps under the sign-in form. The list is ordinary text and is complete by itself; the drawing beside it is decoration and starts as the
// finished plan. landing-motion.js, when it is loaded and motion is allowed, holds the drawing in place and moves it with the scroll.
import { useLayoutEffect, useRef } from "react"; import { t, locale } from "../lib/i18n.js"; import { EXAMPLE, STEPS, dayOf, paint } from "./story.js"; import { Tick } from "../ui/ui.jsx";
const weekday = i => new Intl.DateTimeFormat(locale(), { weekday: "long", timeZone: "UTC" }).format(Date.UTC(2024, 0, 1 + i)); // 1 January 2024 was a Monday

// The lecture page, drawn once. Each piece of paper shows its own eighth of it.
const Page = () => (<svg width="0" height="0" style={{ position: "absolute" }}><symbol id="lecture" viewBox="0 0 160 200"><rect width="160" height="200" fill="var(--paper)" />
  <path d="M14 18H96" stroke="var(--brown)" strokeWidth="7" /><path d="M14 30H70" stroke="var(--slate)" strokeWidth="3" /><path d="M14 44H146M14 52H140M14 60H146M14 68H118" stroke="var(--brown)" strokeWidth="1.6" opacity=".7" />
  <path d="M14 82h30v14H14zM44 82h18v14H44zM62 82h46v14H62zM108 82h38v14h-38z" fill="none" stroke="var(--brown)" strokeWidth="1.6" /><path d="M14 82h30v14H14z" fill="var(--mark)" /><path d="M62 82h46v14H62z" fill="var(--slate)" /><path d="M108 82h38v14h-38z" fill="var(--slate)" />
  <path d="M14 108H140M14 116H146M14 124H92" stroke="var(--brown)" strokeWidth="1.6" opacity=".7" /><path d="M20 138V184H82" fill="none" stroke="var(--brown)" strokeWidth="2" /><path d="M22 180C36 178 42 146 56 144S72 160 80 142" fill="none" stroke="var(--slate)" strokeWidth="2.6" />
  <path d="M96 142H146M96 150H140M96 158H146M96 166H130M96 178H146M96 186H120" stroke="var(--brown)" strokeWidth="1.6" opacity=".7" /><path d="M92 136V190" stroke="var(--mark)" strokeWidth="3" /></symbol></svg>);

const Piece = ({ i, topic, question, unit }) => { const day = dayOf(i), exam = day === EXAMPLE.length - 1;
  return (<div className="piece"><svg className="face front" viewBox={`${(i % 2) * 80} ${(i >> 1) * 50} 80 50`}><use href="#lecture" width="160" height="200" /><rect className="p-shade" x="0" y="0" width="160" height="200" fill="var(--brown)" opacity="0" /></svg>
    <div className="face back"><i className={`p-tab u${unit}`} /><b>{topic}</b><span>{question}</span><span className="p-tick"><Tick /></span><span className="p-sure">{t("Fairly sure")}</span><i className="p-veil" />
      <div className={"p-plan" + (exam ? " exam" : "")}><em>{exam ? t("Exam") : weekday(day)}</em>{!exam && <span>{topic}</span>}</div></div></div>); };

export default function Story() {
  const stage = useRef(); useLayoutEffect(() => paint(stage.current, STEPS.length), []);
  return (<section className="story" id="ten-steps" tabIndex={-1} aria-labelledby="story-h">
    <h2 id="story-h" className="H">{t("From a lecture page to a daily plan")}</h2>
    <div className="story-in"><div className="stage-hold"><div className="stage" ref={stage} aria-hidden="true"><Page />
      <div className="scene"><div className="paper">{EXAMPLE.map(([topic, question, unit], i) => <Piece key={topic} {...{ i, topic, question, unit }} />)}<i className="scan" /></div></div>
      <div className="counts"><span><b className="N n-cards" /> {t("cards")}</span><span><b className="N n-days" /> {t("days planned")}</span></div>
      <div className="rail">{STEPS.map((_, k) => <span key={k} className="hole"><i>{k + 1}</i></span>)}</div></div></div>
      <ol className="steps">{STEPS.map(([head, text], k) => <li key={head}><span className="N" aria-hidden="true">{k + 1}</span><div><h3>{t(head)}</h3><p>{t(text)}</p></div></li>)}</ol></div>
    <p className="small">{t("The page, the cards and the week drawn here are an example.")}</p>
  </section>);
}
