// Calendar helpers. Dates are plain "YYYY-MM-DD" strings in the learner's own calendar, so a day never shifts with the time zone.
// "Today" comes from the learner's saved time zone (India when none is saved), never from the device's own date, so the browser and the server agree.
import { calendarDate, studyDate } from "../../../shared/studyday.js";
import { locale, t } from "./i18n.js";
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const learner = () => { try { return JSON.parse(localStorage.getItem("ff.user")) || {}; } catch { return {}; } };
// The study date: before the learner's rollover hour (04:00 unless changed) the night still belongs to the day before. It decides which plan day shows.
export const todayStr = (now = Date.now(), u = learner()) => studyDate(+now, u.timezone, u.rolloverHour);
// The calendar date in the learner's zone. It decides "Exam today", "Exam tomorrow" and whether a date is in the past.
export const calendarToday = (now = Date.now(), u = learner()) => calendarDate(+now, u.timezone);
const utc = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
export const addDays = (s, n) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10);
// Whole days from `from` to the exam date; 0 on the day, negative after it.
export const daysLeft = (examDate, from = calendarToday()) => (examDate ? Math.round((utc(String(examDate).slice(0, 10)) - utc(from)) / 864e5) : null);
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 864e5);
// Monday to Sunday around a date.
export const weekOf = s => { const dow = (new Date(utc(s)).getUTCDay() + 6) % 7, start = addDays(s, -dow); return Array.from({ length: 7 }, (_, i) => addDays(start, i)); };
const shown = (s, o) => new Date(utc(s)).toLocaleDateString(locale(), { ...o, timeZone: "UTC" });
export const dayName = s => shown(s, { weekday: "short" }).toUpperCase();
export const dayLetter = s => shown(s, { weekday: "narrow" });
export const longDay = s => shown(s, { weekday: "long", day: "numeric", month: "long" });
export const fullDate = s => shown(s, { day: "numeric", month: "long", year: "numeric" });
export const weekdayWord = s => shown(s, { weekday: "long" });
export const shortDate = s => shown(s, { day: "numeric", month: "short" });
export const shortDay = s => shown(s, { weekday: "short", day: "numeric", month: "short" });
export const examFlag = n => (n == null || n < 0 ? null : n === 0 ? t("Exam today") : n === 1 ? t("Exam tomorrow") : t("Exam in {n} days", { n }));
