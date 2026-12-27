import { useState } from "react";
import { isStill } from "../lib/nav.js";
import { flash } from "../theme/fx.js";
import { api } from "../lib/api.js";
import { t } from "../lib/i18n.js";
import { useAsync } from "../lib/hooks.js";
import { Ticket } from "../ui/ui.jsx";
import { cleanPoints } from "../lib/points.js";
import Md from "../ui/Md.jsx";
import Tree from "../lib/tree.js";
import { Title, Empty, Failed, Load } from "../ui/shellkit.jsx";

/* ---------- Learn ---------- */
const secId = (d, n) => `sec-${d._id}-${n}`;
function Learn() {
  const s = useAsync(() => api("/decks"), []), [i, setI] = useState(0), [guess, setGuess] = useState({});
  const [opened, setOpened] = useState({}); // section id -> open, once the learner has chosen; the first section of each material starts open
  const jump = id => { // a link in the map: open the section, scroll to it, flash it, and put focus on its heading button
    setOpened(o => ({ ...o, [id]: true }));
    requestAnimationFrame(() => { const el = document.getElementById(id); if (!el) return; el.scrollIntoView({ block: "start", behavior: isStill() ? "auto" : "smooth" }); el.querySelector("button")?.focus({ preventScroll: true }); flash(el.querySelector(".sec-h")); });
  };
  if (s.loading) return <Load>{t("Loading topics…")}</Load>; if (s.error) return <Failed title={t("Learn")} s={s} />;
  const ready = s.data.filter(d => d.status === "ready");
  if (!ready.length) return (<><Title m={44} x={96}>{t("Learn")}</Title><div style={{ marginTop: 24 }}><Empty title={t("No topics yet.")} text={t("Add study material and the topics found in it appear here.")} actions={<Ticket href="#app/materials">{t("Add study material")}</Ticket>} /></div></>);
  const d = ready[Math.min(i, ready.length - 1)], mine = guess[d._id] ?? localStorage.getItem("ff.guess." + d._id) ?? "";
  return (<div className="learn"><section><Title m={44} x={52}>{t("Learn")}</Title>
    <nav className="topics" aria-label={t("Your materials")}>{ready.map((x, n) => <button type="button" key={x._id} aria-current={x._id === d._id} onClick={() => setI(n)}><span>{x.title}</span></button>)}</nav>
    <p style={{ marginTop: 16 }}><a className="lk" href="#app/ask">{t("Ask your notes")}</a></p></section>
    <section style={{ paddingTop: 24 }}><h2 className="N" style={{ fontSize: "2.125rem", letterSpacing: ".04em" }}>{d.title}</h2>
      {d.prequestions?.length > 0 && <div style={{ marginTop: 16 }}><h2 className="lab acc">{t("Before you read")}</h2><p className="small">{t("Optional. Think about these, then read on.")}</p><ol>{d.prequestions.map((p, n) => <li key={n}><Md inline>{p}</Md></li>)}</ol></div>}
      <div className="rule acc" style={{ marginTop: 14, paddingTop: 8 }}><h3 className="lab acc" style={{ fontSize: "1.125rem" }}>{t("Predict first")}</h3>
        <label htmlFor="p" className="fd">{t("Before you read the summary: what do you expect this material to say about {title}?", { title: d.title })}</label>
        <input id="p" className="in" value={mine} onChange={e => { setGuess({ ...guess, [d._id]: e.target.value }); try { localStorage.setItem("ff.guess." + d._id, e.target.value.slice(0, 300)); } catch { /* optional */ } }} placeholder={t("Your guess, in a few words")} maxLength={300} />
        <div className="help" style={{ marginTop: 4 }}>{t("Optional. The summary appears either way. Your guess stays on this device.")}</div></div>
      {d.summary && <div className="sub" style={{ marginTop: 18, maxWidth: "none" }}><Md>{d.summary}</Md></div>}
      {(d.outline || []).length > 0 && <div style={{ marginTop: 14 }}>{d.outline.map((o, n) => { const id = secId(d, n), open = id in opened ? opened[id] : n === 0, pts = cleanPoints(o.points);
        return (<section key={d._id + n} id={id} className="sec" data-open={open}><h3 className="sec-h"><button type="button" aria-expanded={open} aria-controls={id + "-b"} onClick={() => setOpened({ ...opened, [id]: !open })}><Md inline>{o.heading}</Md></button></h3>
          <div className="sec-b" id={id + "-b"}><div className="sec-i">{pts.length > 0 && <ul className="kp">{pts.map((p, k) => <li key={k} style={{ "--i": Math.min(k, 7) }}><Md inline>{p}</Md></li>)}</ul>}</div></div></section>); })}</div>}
      <div className="tk-wrap" style={{ marginTop: 22 }}><Ticket href="#app/practice">{t("Practise these topics")}</Ticket></div></section>
    <aside style={{ paddingTop: 34 }}><h2 className="lab acc" style={{ fontSize: "1.125rem" }}>{t("Map of this material")}</h2>
      {(d.outline || []).length > 0 && <ul className="map" aria-label={t("Sections of {title}", { title: d.title })}>{d.outline.map((o, n) => <li key={n}><a href="#app/learn" onClick={e => { e.preventDefault(); jump(secId(d, n)); }}>{o.heading}</a></li>)}</ul>}
      {d.tree?.length > 0 && <nav aria-label={t("Mind map of {title}", { title: d.title })} style={{ marginTop: 18 }}><Tree nodes={d.tree} label={n => <Md inline>{n.title}</Md>} /></nav>}</aside></div>);
}

export default Learn;
