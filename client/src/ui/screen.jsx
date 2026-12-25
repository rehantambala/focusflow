import { t } from "../lib/i18n.js"; import { session } from "../lib/api.js"; import { daysBetween } from "../lib/dates.js"; import { useNow, viewNow } from "../lib/now.js"; import { travelled } from "../lib/road.js"; import { METHOD } from "../lib/methods.js"; import { Ticket } from "./ui.jsx";
// The frame of a signed-in screen: a coloured band with the title across it, then the content, then the note on the method behind the screen.
// ground: amber, crimson, teal or soft. The letters are drawn one by one, so they are hidden from screen readers and the title is given whole.
// About how wide a letter of the title is, in ems of its condensed face (measured), so that the longest title still fits a phone.
const widthOf = c => (/[MW]/i.test(c) ? 0.72 : /[I ]/i.test(c) ? 0.28 : 0.52);
export function Screen({ ground, title, size, headRef, chips, note, rail, method, children }) {
  const words = [...title];
  return (<><header className="hero" data-hero={ground} data-size={size}><div className="hero-in"><h1 ref={headRef} tabIndex={headRef ? -1 : undefined} className="hero-t" style={{ "--n": words.reduce((n, c) => n + widthOf(c), 0).toFixed(2) }}><span className="sr">{title}</span><span aria-hidden="true">{words.map((c, i) => <b key={i} style={{ "--i": i }}>{c === " " ? "\u00a0" : c}</b>)}</span></h1>
    {(chips || note) && <div className="hero-s">{chips}{note && <span className="hero-n">{note}</span>}</div>}{rail}</div></header>
    <div className="hb">{children}{method && <Method k={method} />}</div></>);
}
export const Chip = ({ tone, n, children }) => <span className="chip" data-tone={tone}>{n != null && <b>{n}</b>}{children}</span>;
export function Method({ k }) { const [head, text] = METHOD[k]; return (<aside className="mth" aria-label={t("Method")}><span className="lab" aria-hidden="true">{t("Method")}</span><strong>{t(head)}</strong><span>{t(text)}</span></aside>); }
export const Stats = ({ items }) => (<dl className="stats">{items.map(x => <div key={x.label}><dt>{x.label}</dt><dd>{x.value}</dd></div>)}</dl>);
export const Box = ({ title, className = "", children }) => <section className={`box ${className}`.trim()}>{title && <h2 className="lab acc">{title}</h2>}{children}</section>;
// One choice at a time from a short row of buttons. `none` lets the chosen one be put back.
export const Chips = ({ label, options, value, onChange, none, className = "chs" }) => (<div className={className} role="group" aria-label={label}>{options.map(([id, words]) =>
  <button type="button" key={id} className="chp" aria-pressed={value === id} onClick={() => onChange(none && value === id ? null : id)}>{words}</button>)}</div>);
// The ticket button at its own width, for a row of actions. tone: amber or crimson; none is the plain one.
export const Go = ({ tone = "", ...p }) => <Ticket className={`go ${tone}`.trim()} {...p} />;
// The road from the first day of the plan to the exam, with today on it. Nothing is drawn until both dates are known.
export function Rail() {
  const u = session.user(), { calendarDate } = viewNow(u, useNow()), at = travelled(u?.planStart, u?.examDate, calendarDate); if (at == null) return null;
  const days = daysBetween(u.planStart.slice(0, 10), u.examDate.slice(0, 10)), stops = days >= 8 ? [0, 25, 50, 75] : [0];
  return (<div className="hroad" style={{ "--p": at }}><i />{stops.map(p => <span key={p} className="hroad-m" style={{ left: `${p}%` }} data-at={p}>{t("Day {n}", { n: Math.round(days * p / 100) + 1 })}</span>)}
    <span className="hroad-pin" data-side={at < .12 ? "start" : at > .72 ? "end" : undefined}><b>{t("Today")}</b></span>{at <= .72 && <span className="hroad-end">{t("Exam")}</span>}</div>);
}
// On or off, with the word in the control. The change is reported by the page once it is saved.
export const Switch = ({ on, label, onChange }) => <button type="button" role="switch" className="sw" aria-checked={!!on} aria-label={label} onClick={() => onChange(!on)}><i aria-hidden="true" /><span aria-hidden="true">{on ? t("On") : t("Off")}</span></button>;
