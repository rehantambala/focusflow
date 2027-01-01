// The focus timer of a session: 25 or 50 minutes, one notice when they are over, and no sound. It changes nothing in what is asked or marked.
import { useEffect, useRef, useState } from "react"; import { session } from "./api.js"; import { methodsOf } from "./methods.js"; import { t, tn } from "./i18n.js";
export const LENGTHS = [25, 50], REST = { 25: 5, 50: 10 };
// 0 while the method is off. On without a chosen length means the first one.
export const focusMinutes = user => (methodsOf(user).focusTimer ? user?.preferences?.focusTimerMinutes || LENGTHS[0] : 0);
// Whole minutes left, rounded up; 0 when the time is over. before: seconds already spent on a session that is taken up again; once past the length, a new count begins.
export const minutesLeft = (minutes, began, now, before = 0) => Math.max(0, Math.ceil(minutes - (before < minutes * 60 ? before / 60 : 0) - (now - began) / 60e3));
export function useFocusTimer(before = 0) {
  const minutes = useRef(focusMinutes(session.user())).current, began = useRef(Date.now()), [left, setLeft] = useState(() => minutesLeft(minutes, began.current, began.current, before));
  useEffect(() => { if (!minutes) return; const tick = () => { const n = minutesLeft(minutes, began.current, Date.now(), before); setLeft(n); if (!n) clearInterval(id); }, id = setInterval(tick, 1000); document.addEventListener("visibilitychange", tick); return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); }; }, []);
  if (!minutes) return null;
  return { line: left > 0 ? tn(left, "Focus timer: {n} minute left.", "Focus timer: {n} minutes left.") : "", notice: left > 0 ? "" : t("{n} minutes are over. Rest for {rest}, then go on. Your place is kept.", { n: minutes, rest: REST[minutes] }) };
}
