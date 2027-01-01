import { useState } from "react"; import { isStill } from "../lib/nav.js"; import { flash } from "../theme/fx.js"; import { api } from "../lib/api.js"; import { t } from "../lib/i18n.js"; import { useAsync } from "../lib/hooks.js"; import { cleanPoints } from "../lib/points.js";
import Md from "../ui/Md.jsx"; import Tree from "../lib/tree.js"; import { Failed, Load } from "../ui/shellkit.jsx"; import { NoNotes } from "../ui/StateCard.jsx"; import { Chips, Go, Screen } from "../ui/screen.jsx";

/* ---------- Learn: guess first, then the summary, then its sections. The list beside it leads to each section. ---------- */
const secId = (d, n) => `sec-${d._id}-${n}`, plainName = s => s.replace(/\.(pdf|docx|pptx|xlsx|csv|txt|md|png|jpe?g)$/i, "");
const first = () => { try { return sessionStorage.getItem("ff.learn"); } catch { return null; } };
export default function Learn() {
  const s = useAsync(() => api("/decks"), []), [id, setId] = useState(first), [guess, setGuess] = useState({}), [seen, setSeen] = useState({}); // seen: the materials whose summary has been asked for
  const [opened, setOpened] = useState({}); // section id -> open, once the learner has chosen; the first section of each material starts open
  if (s.loading) return <Load>{t("Loading topics…")}</Load>; if (s.error) return <Failed s={s} />;
  const ready = s.data.filter(d => d.status === "ready");
  if (!ready.length) return <NoNotes />;
  const d = ready.find(x => x._id === id) || ready[0], mine = guess[d._id] ?? localStorage.getItem("ff.guess." + d._id) ?? "", outline = d.outline || [], shown = !!seen[d._id];
  const after = f => requestAnimationFrame(() => requestAnimationFrame(f)), show = () => { setSeen({ ...seen, [d._id]: true }); after(() => document.getElementById("sum")?.focus({ preventScroll: true })); };
  const jump = sec => { // a name in the list: show the summary, open the section, scroll to it, flash it, and put focus on its heading button
    setSeen({ ...seen, [d._id]: true }); setOpened(o => ({ ...o, [sec]: true }));
    after(() => { const el = document.getElementById(sec); if (!el) return; el.scrollIntoView({ block: "center", behavior: isStill() ? "auto" : "smooth" }); el.querySelector("button")?.focus({ preventScroll: true }); flash(el.querySelector(".sec-h")); }); };
  return (<Screen title={plainName(d.title)} size="small" note={t("Guess what it says, then read it.")} chips={ready.length > 1 && <Chips label={t("Your materials")} value={d._id} onChange={setId} options={ready.map(x => [x._id, plainName(x.title)])} />}>
    <div className="two"><section className="box">{!shown ? <><h2 className="ser">{t("Before you read")}</h2>
      {d.prequestions?.length > 0 && <><p>{t("Optional. Think about these, then read on.")}</p><ol>{d.prequestions.map((p, n) => <li key={n}><Md inline>{p}</Md></li>)}</ol></>}
      <label htmlFor="p" className="fd">{t("What do you expect this material to say?")}</label>
      <input id="p" className="in" value={mine} onChange={e => { setGuess({ ...guess, [d._id]: e.target.value }); try { localStorage.setItem("ff.guess." + d._id, e.target.value.slice(0, 300)); } catch { /* optional */ } }} placeholder={t("Your guess, in a few words")} maxLength={300} aria-describedby="ph" />
      <p id="ph" className="help">{t("Optional. The summary appears either way. Your guess stays on this device.")}</p><div className="row"><Go onClick={show}>{t("Show the summary")}</Go></div></>
      : <><h2 id="sum" tabIndex={-1} className="ser">{t("Summary")}</h2>{mine && <p>{t("You guessed: {guess}", { guess: mine })}</p>}<div className="bdt">{d.summary ? <Md>{d.summary}</Md> : t("No summary was written for this material.")}</div>
        {outline.map((o, n) => { const sec = secId(d, n), open = sec in opened ? opened[sec] : n === 0, pts = cleanPoints(o.points);
          return (<section key={sec} id={sec} className="sec" data-open={open}><h3 className="sec-h"><button type="button" aria-expanded={open} aria-controls={sec + "-b"} onClick={() => setOpened({ ...opened, [sec]: !open })}><Md inline>{o.heading}</Md></button></h3>
            <div className="sec-b" id={sec + "-b"}><div className="sec-i">{pts.length > 0 && <ul className="kp">{pts.map((p, k) => <li key={k} style={{ "--i": Math.min(k, 7) }}><Md inline>{p}</Md></li>)}</ul>}</div></div></section>); })}</>}</section>
      <aside>{outline.length > 0 && <><h2 className="ser two-h">{t("In this material")}</h2><ul className="mem">{outline.map((o, n) => <li key={n}><button type="button" className="lk" onClick={() => jump(secId(d, n))}><Md inline>{o.heading}</Md></button></li>)}</ul></>}
        <div className="row"><Go href="#app/practice">{t("Practise these topics")}</Go><a className="lk" href="#app/ask">{t("Ask about it")}</a></div></aside></div>
    <MindMap d={d} outline={outline} /></Screen>);
}
// The mind map, open below the summary. An upload without a stored tree says so and shows its outline.
function MindMap({ d, outline }) {
  const drawn = d.tree?.length > 0, title = plainName(d.title);
  return (<section className="box map-w" aria-labelledby="map-h"><h2 id="map-h" className="ser">{t("Mind map")}</h2>
    {drawn ? <Tree nodes={d.tree} title={title} name={t("Mind map of {title}", { title })} label={n => <Md inline>{n.title}</Md>} />
      : <><p>{outline.length ? t("No mind map was made for this material. This is its outline.") : t("No mind map was made for this material.")}</p>{outline.length > 0 && <ul className="kp">{outline.map((o, n) => <li key={n}><Md inline>{o.heading}</Md></li>)}</ul>}</>}</section>);
}
