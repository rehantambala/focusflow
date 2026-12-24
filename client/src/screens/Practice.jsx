import { useEffect, useRef, useState } from "react";
import { t } from "../lib/i18n.js"; import { Answer, Marks } from "../ui/parts.jsx"; import { Cross, Rich, Tick, Ticket } from "../ui/ui.jsx"; import { ReportQuestion } from "../ui/Feedback.jsx";
import { answered, answerText, judge, kindOf, letter, mark, signed, verdictFlag, CERTAINTY, ERROR_TYPES } from "../lib/session.js";
import Md from "../ui/Md.jsx"; import Source from "../ui/Source.jsx";

const COLS = { "--a": "7fr", "--b": "5fr", "--gap": "56px" };
// Screen 1: the answer, then how sure. Both can be changed until "Check answer" is pressed. Keys 1, 2 and 3 choose the certainty.
export function Ask({ item, pick, level, onPick, onLevel, onCheck, headRef, count, exit }) {
  const has = answered(item, pick), ready = has && level > 0, key = useRef(); key.current = has ? onLevel : null;
  useEffect(() => { const k = e => { if (!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && ["1", "2", "3"].includes(e.key)) key.current?.(+e.key); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  return (<div className="pr"><div className="cols" style={COLS}><section>{count}<div className="qtopic">{item.topic}</div><h1 ref={headRef} tabIndex={-1} className="qtext"><Md inline>{item.q}</Md></h1>
    <p className="lab acc step">{kindOf(item) === "mcq" ? t("Step 1. Choose one answer") : t("Step 1. Give your answer")}</p><Answer q={item} pick={pick} onPick={onPick} /></section>
    <aside className="sure" data-on={has || undefined}><h2 className="lab acc">{t("Step 2. How sure are you?")}</h2><p role="status">{has ? t("Be honest. It decides what you revise first.") : t("Choose an answer first.")}</p>
      <div className="ops" role="group" aria-label={t("How sure are you?")}>{CERTAINTY.map(c => (<button type="button" key={c.level} className="op" disabled={!has} aria-pressed={level === c.level} onClick={() => onLevel(c.level)}>
        <b className="l">{c.level}</b><span className="t">{t(c.label)} <span className="small num">{t("Right {right}, wrong {wrong}", { right: signed(mark(c.level, true)), wrong: signed(mark(c.level, false)) })}</span></span></button>))}</div>
      <p className="small">{t("Practice scoring only. Mock tests use the real exam marks.")}</p>
      <Ticket className={ready ? "" : "lock"} disabled={!ready} onClick={onCheck}>{t("Check answer")}{!ready && <span className="small">{t("Choose an answer and how sure you are.")}</span>}</Ticket></aside></div>
    <div className="pr-foot">{exit}</div></div>);
}

// Screen 2: the verdict and the score, then the reason. What went wrong is asked only after a wrong answer.
export function Result({ item, pick, level, last, headRef, count, exit, onType, onNext }) {
  const [type, setType] = useState(null), right = judge(item, pick), mcq = kindOf(item) === "mcq";
  return (<div className="pr res"><div className="cols" style={COLS}><section>{count}
    <h1 ref={headRef} tabIndex={-1} className={"vb H " + (right ? "ok" : "no")}><span>{verdictFlag(level, right)}</span><span className="st" aria-hidden="true"><span className="stamped">{right ? <Tick /> : <Cross />}</span></span></h1>
    <p className="sub"><Rich text={t("You chose {answer} and said “{certainty}”.")} parts={{ answer: <strong>{answerText(item, pick)}{mcq && <>, <Md inline>{item.options[pick]}</Md></>}</strong>, certainty: t(CERTAINTY[level - 1].label) }} /></p>
    <div className="key"><h2 className="lab acc">{t("Correct answer")}</h2>{kindOf(item) === "nat" ? <p className="k">{answerText(item)}</p> : [item.answer].flat().map(n => <p className="k" key={n}><b className="N">{letter(n)}</b><span><Md inline>{item.options[n]}</Md></span></p>)}</div>
    <p className="N score"><span className="pop"><Marks level={level} right={right} /></span></p><p className="small">{t("Practice score. It is not an exam mark.")}</p></section>
    <section className="pr-why"><h2 className="lab acc">{t("Why this is the answer")}</h2><div className="sub"><Md>{item.explanation}</Md></div><Source src={item.src} />
      {!right && <div role="group" aria-labelledby="wrong-why" className="reasons"><h2 className="lab acc" id="wrong-why">{t("What went wrong? One tap")}</h2>
        <div className="ops">{ERROR_TYPES.map(e => <button type="button" key={e.id} className="op" aria-pressed={type === e.id} onClick={() => { setType(e.id); onType(e.id); }}><span className="t">{t(e.label)}</span></button>)}</div>
        <p className="small" role="status">{type ? `${t(ERROR_TYPES.find(e => e.id === type).note)} ${t("Saved with this answer.")}` : t("Optional. Only you can say which it was.")}</p></div>}
      <Ticket onClick={onNext}>{last ? t("Finish session") : t("Next question")}</Ticket></section></div>
    <div className="pr-foot">{item.deck && <ReportQuestion item={item} />}{exit}</div></div>);
}
