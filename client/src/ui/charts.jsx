import { dayName, longDay, shortDate, weekdayWord } from "../lib/dates.js"; import { list, t } from "../lib/i18n.js"; import { fmt } from "../lib/session.js";
// Two small charts drawn from the API's figures. Each is one picture to a screen reader, with every value in its name.
const W = 340, H = 190, LEFT = 40, FOOT = 24, HEAD = 18;
// The lines of the scale: whole steps from at or below the lowest value to at or above the highest, always with zero.
export function scale(values) { const lo = Math.min(0, ...values), hi = Math.max(20, ...values), step = [20, 50, 100].find(s => (hi - lo) / s <= 5) || 200, from = Math.floor(lo / step) * step, to = Math.ceil(hi / step) * step;
  return Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step); }
export const shares = sessions => sessions.map(s => Math.round(s.marks / s.possible * 100));
export function Spark({ sessions }) {
  const v = shares(sessions), lines = scale(v), lo = lines[0], hi = lines.at(-1), y = n => HEAD + (hi - n) * (H - HEAD - FOOT) / (hi - lo), slot = (W - LEFT) / Math.max(v.length, 4), w = Math.min(34, slot - 6);
  return (<svg className="spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("Marks as a share of the possible marks, oldest session first: {values}.", { values: list(v.map((n, i) => `${longDay(sessions[i].at.slice(0, 10))}, ${fmt(n)}%`)) })}>
    {lines.map(n => <g key={n}><line x1={LEFT} x2={W} y1={y(n)} y2={y(n)} className={n ? undefined : "zero"} /><text x="0" y={y(n) + 4}>{fmt(n)}%</text></g>)}
    {v.map((n, i) => { const x = LEFT + slot * i + slot / 2, top = Math.min(y(n), y(0)); return (<g key={i}><rect x={x - w / 2} y={top} width={w} height={Math.max(2, Math.abs(y(n) - y(0)))} className={n < 0 ? "low" : i === v.length - 1 ? "last" : undefined} data-last={i === v.length - 1 || undefined} />
      <text x={x} y={n < 0 ? Math.max(y(n), y(0)) + 13 : top - 5} textAnchor="middle">{fmt(n)}</text></g>); })}
    {[0, v.length - 1].filter((n, i, a) => a.indexOf(n) === i).map(i => <text key={i} x={LEFT + slot * i + slot / 2} y={H - 4} textAnchor="middle">{shortDate(sessions[i].at.slice(0, 10))}</text>)}</svg>);
}
// Minutes a day, Monday to Sunday, with the daily goal as a dashed line. A rest day says so; a day to come is empty.
export function WeekBars({ days, goal }) {
  const most = Math.max(goal * 1.2, ...days.map(d => d.minutes)), told = d => (d.state === "rest" ? t("{day}, rest day", { day: weekdayWord(d.date) }) : d.state === "next" ? t("{day}, still to come", { day: weekdayWord(d.date) }) : d.isToday ? t("{day}, {n} minutes so far", { day: weekdayWord(d.date), n: d.minutes }) : t("{day}, {n} minutes", { day: weekdayWord(d.date), n: d.minutes }));
  return (<div className="wkb" role="img" aria-label={t("Minutes studied: {days}. The goal is {goal} a day.", { days: list(days.map(told)), goal })}><div className="wkb-g" style={{ "--y": goal / most }}><em>{t("{n} min", { n: goal })}</em></div>
    {days.map(d => <div key={d.date} className="wkb-c" data-state={d.isToday ? "today" : d.state}><b>{d.state === "rest" ? t("Rest") : d.state === "next" ? "" : d.minutes}</b><i style={{ "--y": d.minutes / most }} /><span>{dayName(d.date)}</span></div>)}</div>);
}
