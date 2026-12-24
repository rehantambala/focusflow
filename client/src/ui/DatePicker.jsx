// Our own date field: type a date as dd/mm/yyyy, or choose it from a calendar. The calendar follows the ARIA grid pattern.
import { useEffect, useId, useRef, useState } from "react";
import { session } from "../lib/api.js"; import { t } from "../lib/i18n.js";
import { addDays, todayStr } from "../lib/dates.js";
import { addMonths, clamp, formatDmy, inRange, keyTarget, maxDefault, monthGrid, names, parseDmy, stepTime } from "../lib/calendar.js";

const QUICK = [30, 60, 90];

export default function DatePicker({ value = "", onChange, min = todayStr(), max = maxDefault(), withTime = false, id, lang = session.user()?.language, required }) {
  const auto = useId(), fieldId = id || auto, today = todayStr(), n = names(lang);
  const [text, setText] = useState(formatDmy(value)), [time, setTime] = useState(value.slice(11, 16) || "09:00"), [error, setError] = useState("");
  const [open, setOpen] = useState(false), [years, setYears] = useState(false), [view, setView] = useState(clamp(value.slice(0, 10) || today, min, max));
  const box = useRef(), field = useRef(), pop = useRef(), emitted = useRef(value), wantFocus = useRef(false);
  const chosen = parseDmy(text);

  // A value set from outside replaces what is in the field; a value this field sent does not, so half-typed text is not wiped.
  useEffect(() => { if (value === emitted.current) return; emitted.current = value; setText(formatDmy(value)); if (value.length > 10) setTime(value.slice(11, 16)); }, [value]);
  const send = (date, at = time) => { const v = date && inRange(date, min, max) ? (withTime ? `${date}T${at}` : date) : ""; emitted.current = v; onChange?.(v); };
  const complain = m => { setError(m); field.current?.setCustomValidity(m); };
  const check = () => complain(!text.trim() ? "" : !chosen ? t("Enter the date as day, month and year, for example 05/03/2027.")
    : !inRange(chosen, min, max) ? t("Choose a date from {from} to {to}.", { from: formatDmy(min), to: formatDmy(max) }) : "");

  const show = () => { setView(clamp(chosen || today, min, max)); setYears(false); setOpen(true); wantFocus.current = true; };
  const close = (refocus = true) => { setOpen(false); if (refocus) field.current?.focus(); };
  const pick = date => { setText(formatDmy(date)); complain(""); send(date); setView(date); if (!withTime) close(); };
  const move = to => { setView(clamp(to, min, max)); wantFocus.current = true; };
  const tick = (unit, by) => { const at = stepTime(time, unit, by); setTime(at); if (chosen) send(chosen, at); };

  useEffect(() => { if (!open || !wantFocus.current) return; wantFocus.current = false; pop.current?.querySelector(years ? '[aria-pressed="true"]' : `[data-d="${view}"]`)?.focus(); }, [open, years, view]);
  useEffect(() => { if (!open) return; const away = e => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", away); return () => document.removeEventListener("pointerdown", away); }, [open]);

  const keys = e => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return close(); }
    if (e.key !== "Tab") return;
    const all = [...pop.current.querySelectorAll('button:not([tabindex="-1"]),[tabindex="0"]')], first = all[0], last = all.at(-1); // focus stays inside the calendar until it is closed
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  const gridKeys = e => { const to = keyTarget(view, e.key, e.shiftKey); if (to) { e.preventDefault(); move(to); } };
  const month = view.slice(0, 7), before = month <= min.slice(0, 7), after = month >= max.slice(0, 7);
  const yearList = Array.from({ length: +max.slice(0, 4) - +min.slice(0, 4) + 1 }, (_, i) => +min.slice(0, 4) + i);

  const stepper = (unit, label, value) => (<div className="dp-step" role="group" aria-label={label}><span className="lab">{label}</span>
    <button type="button" aria-label={t("{label}: less", { label })} onClick={() => tick(unit, -1)}>−</button>
    <span role="spinbutton" tabIndex="0" aria-label={label} aria-valuenow={+value} aria-valuemin="0" aria-valuemax={unit === "hour" ? 23 : 55} aria-valuetext={value}
      onKeyDown={e => { const by = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (by) { e.preventDefault(); tick(unit, by); } }}>{value}</span>
    <button type="button" aria-label={t("{label}: more", { label })} onClick={() => tick(unit, 1)}>+</button></div>);

  return (<div className="dp" ref={box}>
    <div className="dp-field">
      <input ref={field} id={fieldId} className="in" type="text" inputMode="numeric" autoComplete="off" placeholder="dd/mm/yyyy" value={text} required={required} aria-invalid={!!error}
        aria-describedby={error ? `${fieldId}-e` : `${fieldId}-h`} onChange={e => { setText(e.target.value); complain(""); send(parseDmy(e.target.value)); }} onBlur={check} />
      <button type="button" className="dp-open" aria-label={t("Choose a date from the calendar")} aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : show())}>
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5H19V19H3Z M3 9H19 M7 2V7 M15 2V7" fill="none" stroke="currentColor" strokeWidth="2" /></svg></button></div>
    <span id={`${fieldId}-h`} className="sr">{t("Day, month and year")}</span>
    {error && <p id={`${fieldId}-e`} role="alert" className="small dp-error">{error}</p>}
    {open && <><div className="dp-back" aria-hidden="true" onClick={() => close()} />
      <div className="dp-pop" ref={pop} role="dialog" aria-modal="true" aria-label={t("Choose a date")} onKeyDown={keys}>
        <div className="dp-head">
          <button type="button" aria-label={t("Previous month")} aria-disabled={before} onClick={() => !before && setView(clamp(addMonths(view, -1), min, max))}>‹</button>
          <button type="button" className="dp-title" aria-expanded={years} onClick={() => { setYears(!years); wantFocus.current = true; }}><span id={`${fieldId}-m`} aria-live="polite">{n.month(view)}</span><span className="sr">, {t("choose a year")}</span></button>
          <button type="button" aria-label={t("Next month")} aria-disabled={after} onClick={() => !after && setView(clamp(addMonths(view, 1), min, max))}>›</button></div>
        {years ? <div className="dp-years" role="group" aria-label={t("Year")}>{yearList.map(y => <button type="button" key={y} aria-pressed={y === +view.slice(0, 4)}
          onClick={() => { setView(clamp(addMonths(view, (y - +view.slice(0, 4)) * 12), min, max)); setYears(false); wantFocus.current = true; }}>{y}</button>)}</div>
          : <table role="grid" aria-labelledby={`${fieldId}-m`} onKeyDown={gridKeys}><thead><tr>{n.weekdays.map(w => <th key={w.long} scope="col" abbr={w.long}>{w.short}</th>)}</tr></thead>
            <tbody>{monthGrid(view).map((week, i) => <tr key={i}>{week.map((d, j) => !d ? <td key={j} /> : <td key={d} role="gridcell" aria-selected={d === chosen}>
              <button type="button" data-d={d} tabIndex={d === view ? 0 : -1} aria-disabled={!inRange(d, min, max)} aria-current={d === today ? "date" : undefined}
                aria-label={n.full(d) + (d === today ? `, ${t("today")}` : "") + (d === chosen ? `, ${t("selected")}` : "")} onClick={() => inRange(d, min, max) && pick(d)}>{+d.slice(8)}</button></td>)}</tr>)}</tbody></table>}
        <div className="dp-quick">{QUICK.map(q => { const d = addDays(today, q); return inRange(d, min, max) && <button type="button" key={q} onClick={() => pick(d)}>{t("In {n} days", { n: q })}</button>; })}</div>
        {withTime && <div className="dp-time">{stepper("hour", t("Hours"), time.slice(0, 2))}{stepper("minute", t("Minutes"), time.slice(3))}</div>}
        <button type="button" className="lk dp-close" onClick={() => close()}>{withTime ? t("Done") : t("Close")}</button>
      </div></>}
  </div>);
}
