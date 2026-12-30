import { said, t } from "../lib/i18n.js"; import Art from "./Art.jsx"; import { Scratch } from "./ui.jsx"; import { usePageHead } from "../lib/hooks.js"; import { METHOD } from "../lib/methods.js"; import { Ticket } from "./ui.jsx";
// The frame of a signed-in screen: the title in capitals with one line beside it, then the content, then the note on the method behind the screen.
export function Screen({ title, size, headRef, chips, note, method, children }) {
  const ref = usePageHead(headRef);
  return (<><header className="pgh" data-size={size}><h1 ref={ref} tabIndex={-1} className="cap">{title}</h1>{note && <p className="ser">{note}</p>}{chips && <div className="pgh-c">{chips}</div>}</header>
    <div className="hb">{children}{method && <Method k={method} />}</div></>);
}
// The first screen of a page: a short title, one line, what to do, and the board beside them. tone: "dk" (evening), "sun" (exam day) or "fin" (afterwards).
export function Hero({ title, line, tone = "", board, back, children }) {
  return (<section className={`hero ${tone}`.trim()}>{back}<div className="hero-t"><h1 ref={usePageHead()} tabIndex={-1} className="cap">{title}</h1>{line && <p className="ser">{line}</p>}{children}</div><div className="hero-f"><div className="slate">{board}</div></div></section>);
}
// A row of cards under a title. Each: { art or big, title, text, action }.
export const Cards = ({ title, note, items, children }) => (<section className="part"><header className="set-h"><h2 className="cap">{title}</h2>{note && <p className="ser">{note}</p>}</header>
  <ul className="cards">{items.map(x => <li key={x.key || x.title} className="card" data-done={x.done || undefined}>{x.art ? <Art k={x.art} /> : <b className="card-n cap">{x.big}</b>}<h3 className="ser">{x.title}</h3>{x.text && <p>{x.text}</p>}{x.action}{x.onDone && <><Scratch /><b className="card-d cap" aria-hidden="true">{t("Done")}</b></>}</li>)}</ul>{children}</section>);
// What is known: each topic is marked as far as the share of right answers. topics: [{ topic, correct, total }].
export function Known({ topics, title, note }) {
  const list = topics.filter(x => x.total > 0).sort((a, b) => b.correct / b.total - a.correct / a.total || b.total - a.total).slice(0, 8); if (!list.length) return null;
  return (<section className="known dk"><h2 className="cap">{title}</h2><p className="ser">{note}</p><ul className="tp">{list.map((x, i) => <li key={x.topic} style={{ "--i": i, "--k": Math.max(.42, Math.min(1, 13 / said(x.topic).length)) }}><span className="tp-n cap">{said(x.topic)}{x.correct > 0 && <i aria-hidden="true" style={{ "--w": `${x.correct / x.total * 100}%` }}>{said(x.topic)}</i>}</span><span className="tp-c">{t("{n} of {total}", { n: x.correct, total: x.total })}</span></li>)}</ul></section>);
}
export const Chip = ({ tone, n, children }) => <span className="chip" data-tone={tone}>{n != null && <b>{n}</b>}{children}</span>;
export function Method({ k }) { const [head, text] = METHOD[k]; return (<aside className="mth" aria-label={t("Method")}><span className="lab" aria-hidden="true">{t("Method")}</span><strong>{t(head)}</strong><span>{t(text)}</span></aside>); }
export const Stats = ({ items }) => (<dl className="stats">{items.map(x => <div key={x.label}><dt>{x.label}</dt><dd>{x.value}</dd></div>)}</dl>);
export const Box = ({ title, className = "", children }) => <section className={`box ${className}`.trim()}>{title && <h2 className="lab acc">{title}</h2>}{children}</section>;
// One choice at a time from a short row of buttons. `none` lets the chosen one be put back.
export const Chips = ({ label, options, value, onChange, none, className = "chs" }) => (<div className={className} role="group" aria-label={label}>{options.map(([id, words]) =>
  <button type="button" key={id} className="chp" aria-pressed={value === id} onClick={() => onChange(none && value === id ? null : id)}>{words}</button>)}</div>);
// The main button. tone "out" is the outlined one, for the second choice.
export const Go = ({ tone = "", ...p }) => <Ticket className={tone} {...p} />;
// On or off, with the word in the control. The change is reported by the page once it is saved.
export const Switch = ({ on, label, onChange }) => <button type="button" role="switch" className="sw" aria-checked={!!on} aria-label={label} onClick={() => onChange(!on)}><i aria-hidden="true" /><span aria-hidden="true">{on ? t("On") : t("Off")}</span></button>;
