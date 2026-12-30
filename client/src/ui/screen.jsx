import { t } from "../lib/i18n.js"; import { usePageHead } from "../lib/hooks.js"; import { METHOD } from "../lib/methods.js"; import { Ticket } from "./ui.jsx";
// The frame of a signed-in screen: the title in capitals with one line beside it, then the content, then the note on the method behind the screen.
export function Screen({ title, size, headRef, chips, note, method, children }) {
  const ref = usePageHead(headRef);
  return (<><header className="pgh" data-size={size}><h1 ref={ref} tabIndex={-1} className="cap">{title}</h1>{note && <p className="ser">{note}</p>}{chips && <div className="pgh-c">{chips}</div>}</header>
    <div className="hb">{children}{method && <Method k={method} />}</div></>);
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
