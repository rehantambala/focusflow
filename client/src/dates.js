// Calendar helpers. Dates are plain "YYYY-MM-DD" strings in the learner's own calendar, so a day never shifts with the time zone.
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const todayStr = (now = new Date()) => iso(now);
const utc = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
export const addDays = (s, n) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10);
// Whole days from `from` to the exam date; 0 on the day, negative after it.
export const daysLeft = (examDate, from = todayStr()) => (examDate ? Math.round((utc(String(examDate).slice(0, 10)) - utc(from)) / 864e5) : null);
// Monday to Sunday around a date.
export const weekOf = s => { const dow = (new Date(utc(s)).getUTCDay() + 6) % 7, start = addDays(s, -dow); return Array.from({ length: 7 }, (_, i) => addDays(start, i)); };
const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export const dayName = s => DAYS[(new Date(utc(s)).getUTCDay() + 6) % 7];
export const longDay = s => new Date(utc(s)).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export const weekdayWord = s => new Date(utc(s)).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
export const shortDay = s => new Date(utc(s)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const examFlag = n => (n == null || n < 0 ? null : n === 0 ? "Exam today" : n === 1 ? "Exam tomorrow" : `Exam in ${n} days`);
