// The arithmetic behind the date picker. Dates are plain "YYYY-MM-DD" strings in the learner's own calendar; a time is "HH:mm". Weeks start on Monday.
import { addDays, todayStr } from "./dates.js";

export const LOCALES = { English: "en-IN", Hindi: "hi-IN", Telugu: "te-IN" };
const utc = s => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
const make = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

// Moves by whole months, keeping the day of the month where the new month has it.
export function addMonths(s, n) { const d = utc(s), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, last = daysIn(y, m); return make(y, m, Math.min(d.getUTCDate(), last)); }
export const maxDefault = (today = todayStr()) => addMonths(today, 60); // five years ahead
export const clamp = (s, min, max) => (s < min ? min : s > max ? max : s);
export const inRange = (s, min, max) => s >= min && s <= max;

// The weeks of the month that holds `s`: seven entries each, null outside the month.
export function monthGrid(s) {
  const y = +s.slice(0, 4), m = +s.slice(5, 7) - 1, lead = (utc(make(y, m, 1)).getUTCDay() + 6) % 7;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysIn(y, m) }, (_, i) => make(y, m, i + 1))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

// Where a key takes the focused day, or null when the key is not a movement key.
export function keyTarget(s, key, shift = false) {
  const weekday = (utc(s).getUTCDay() + 6) % 7;
  const moves = { ArrowLeft: () => addDays(s, -1), ArrowRight: () => addDays(s, 1), ArrowUp: () => addDays(s, -7), ArrowDown: () => addDays(s, 7),
    Home: () => addDays(s, -weekday), End: () => addDays(s, 6 - weekday), PageUp: () => addMonths(s, shift ? -12 : -1), PageDown: () => addMonths(s, shift ? 12 : 1) };
  return moves[key]?.() ?? null;
}

// "05/03/2027", also accepted with dots or hyphens and without the leading noughts. Returns "" for anything that is not a real day.
export function parseDmy(text) {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(String(text)); if (!m) return "";
  const [, d, mo, y] = m.map(Number);
  return mo >= 1 && mo <= 12 && d >= 1 && d <= daysIn(y, mo - 1) && y >= 1900 ? make(y, mo - 1, d) : "";
}
export const formatDmy = s => (/^\d{4}-\d{2}-\d{2}/.test(s || "") ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : "");

export function stepTime(time, unit, by) {
  let [h, m] = time.split(":").map(Number);
  if (unit === "hour") h = (h + by + 24) % 24; else m = (m + by * 5 + 60) % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// Month and weekday names in the learner's language, from the browser.
export function names(language) {
  const locale = LOCALES[language] || LOCALES.English, f = o => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...o });
  const month = f({ month: "long", year: "numeric" }), full = f({ day: "numeric", month: "long", year: "numeric", weekday: "long" }), short = f({ weekday: "short" }), long = f({ weekday: "long" });
  const week = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i))); // 1 January 2024 was a Monday
  return { locale, month: s => month.format(utc(s)), full: s => full.format(utc(s)), weekdays: week.map(d => ({ short: short.format(d), long: long.format(d) })) };
}
