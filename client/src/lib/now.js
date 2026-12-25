import { useEffect, useRef, useState } from "react"; import { session } from "./api.js"; import { nextChange, todayView } from "../../../shared/studyday.js";
// The time now, refreshed each minute, at the next boundary (rollover, 18:00, the stop time, midnight) and when the tab is shown again.
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { let timer;
    const tick = () => { const t0 = Date.now(), u = session.user() || {}; setNow(t0); clearTimeout(timer);
      timer = setTimeout(tick, Math.min(60_000 - (t0 % 60_000), nextChange(t0, u.timezone, u.rolloverHour, u.stopHour))); };
    const shown = () => { if (document.visibilityState === "visible") tick(); };
    tick(); addEventListener("focus", shown); document.addEventListener("visibilitychange", shown);
    return () => { clearTimeout(timer); removeEventListener("focus", shown); document.removeEventListener("visibilitychange", shown); }; }, []);
  return now;
}
export const viewNow = (u, now) => todayView({ examDate: u?.examDate, now, timezone: u?.timezone, rollover: u?.rolloverHour, stop: u?.stopHour });

// Seconds a study page has been in use: only while it is shown, and at most five minutes between two steps, so a page left open is not counted as study.
const IDLE = 300;
export function useStudyClock(before = 0) {
  const c = useRef(null); c.current ||= { total: before, last: Date.now(), on: true };
  const take = () => { const x = c.current, now = Date.now(); if (x.on) x.total += Math.min(IDLE, Math.max(0, (now - x.last) / 1000)); x.last = now; return Math.round(x.total); };
  useEffect(() => { const h = () => { take(); c.current.on = document.visibilityState === "visible"; }; document.addEventListener("visibilitychange", h); return () => document.removeEventListener("visibilitychange", h); }, []);
  return take;
}
