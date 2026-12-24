import { useState } from "react"; import { api } from "../lib/api.js"; import { t, tn } from "../lib/i18n.js"; import { useAsync } from "../lib/hooks.js";
import { CAUSES, backLine, causeTag, choseLine, commonest, wordsOf } from "../lib/notebook.js"; import { Rich } from "../ui/ui.jsx"; import { Failed, Load } from "../ui/shellkit.jsx"; import { Chip, Chips, Go, Screen, Stats } from "../ui/screen.jsx"; import Md from "../ui/Md.jsx";

const redo = id => "#app/session?only=mistakes" + (id ? "&mistake=" + id : "");
function Entry({ e }) {
  const words = pick => <Md inline>{wordsOf(e, pick)}</Md>, done = !!e.clearedAt;
  return (<li className="ne" data-cleared={done || undefined}><div className="ne-m"><p className="ne-k">{e.topic}</p><h2><Md inline>{e.question}</Md></h2>
    <p><Rich text={choseLine(e.certainty)} parts={{ chosen: words(e.chosenAnswer), answer: words(e.answer) }} /></p>{e.note && <p><b>{t("Next time:")}</b> {e.note}</p>}
    <div className="ne-n"><span className="ctag">{causeTag(e.cause)}</span>{!done && <><span>{backLine(e)}</span><a className="lk" href={redo(e.id)}>{t("Redo now")}<span className="sr">: {e.question}</span></a></>}</div></div>
    <p className="ne-s">{done ? t("Cleared") : t("Open")}</p></li>);
}
export default function Notebook() {
  const s = useAsync(() => api("/mistakes"), []), [cause, setCause] = useState("all");
  if (s.loading) return <Load>{t("Loading your notebook…")}</Load>; if (s.error) return <Failed title={t("Notebook")} s={s} />;
  const { counts, items } = s.data, shown = items.filter(e => cause === "all" || e.cause === cause), top = commonest(counts.byCause);
  return (<Screen ground="soft" title={t("Notebook")} method="notebook" chips={counts.total > 0 && <Chip n={counts.open}>{t("open")}</Chip>} note={t("Wrong answers, why they went wrong, and when they come back.")}>
    {!counts.total ? <section className="box"><h2 className="lab acc">{t("No mistakes yet")}</h2><p>{t("This notebook keeps each question you answer wrongly, with your reason and the day it returns. Wrong answers appear here automatically. Two right answers in a row clear one.")}</p><div className="row"><Go href="#app/practice">{t("Choose practice")}</Go></div></section>
      : <><Stats items={[{ value: counts.open, label: tn(counts.open, "mistake open", "mistakes open") }, { value: counts.clearedThisWeek, label: t("cleared this week") }, top ? { value: t(top.cause.tag), label: t("most common cause, {n} of {total}", { n: top.n, total: counts.total }) } : { value: "–", label: t("most common cause, none named yet") }]} />
        <Chips className="chs flt" label={t("Filter by cause")} value={cause} onChange={setCause} options={[["all", t("All {n}", { n: counts.total })], ...CAUSES.map(c => [c.id, `${t(c.tag)} ${counts.byCause[c.id]}`])]} />
        <p className="sr" role="status">{tn(shown.length, "{n} entry shown", "{n} entries shown")}</p>
        {shown.length ? <ul className="nes">{shown.map(e => <Entry key={e.id} e={e} />)}</ul> : <p>{t("No entry has this cause.")}</p>}
        {counts.open > 0 && <div className="row"><Go tone="amber" href={redo()}>{tn(counts.open, "Redo the open mistake", "Redo the {n} open mistakes")}</Go></div>}</>}
  </Screen>);
}
