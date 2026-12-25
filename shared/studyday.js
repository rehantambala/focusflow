// The study day, in the learner's own time zone. One pure function, used by the server and the browser, so the two agree.
// The calendar date decides "Exam today" and "Exam tomorrow". The rollover hour decides only which plan day's tasks show:
// before it, the night still belongs to the previous study day.
export const DEFAULT_ZONE = "Asia/Kolkata", DEFAULT_ROLLOVER = 4, DEFAULT_STOP = 21, EVENING_FROM = 18 * 60;

export const validZone = z => { try { new Intl.DateTimeFormat("en", { timeZone: z }); return typeof z === "string" && z.length > 0; } catch { return false; } };
const zoneOf = z => (validZone(z) ? z : DEFAULT_ZONE);
const hourOf = (h, d, min, max) => (Number.isInteger(h) && h >= min && h <= max ? h : d);

// Calendar date ("YYYY-MM-DD") and minutes since local midnight at `now` in `zone`.
export function localClock(now, zone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: zoneOf(zone), year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(+now)).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: +parts.hour * 60 + +parts.minute };
}
const utc = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
export const shiftDate = (s, n) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10);
export const calendarDate = (now, zone) => localClock(now, zone).date;
export function studyDate(now, zone, rollover = DEFAULT_ROLLOVER) {
  const c = localClock(now, zone); return c.minutes < hourOf(rollover, DEFAULT_ROLLOVER, 0, 12) * 60 ? shiftDate(c.date, -1) : c.date;
}
export const examFlag = n => (n == null || n < 0 ? null : n === 0 ? "Exam today" : n === 1 ? "Exam tomorrow" : `Exam in ${n} days`);
const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

// Everything the Today screen decides from the clock.
// mode: "passed" (exam date gone), "late" (after the stop time, before rollover), "examday", "eve" (exam tomorrow, 18:00 to the stop time), "normal".
export function todayView({ examDate, now = Date.now(), timezone, rollover = DEFAULT_ROLLOVER, stop = DEFAULT_STOP } = {}) {
  const zone = zoneOf(timezone), r = hourOf(rollover, DEFAULT_ROLLOVER, 0, 12) * 60, s = hourOf(stop, DEFAULT_STOP, 19, 23) * 60;
  const { date, minutes } = localClock(now, zone), study = minutes < r ? shiftDate(date, -1) : date;
  const exam = examDate ? String(examDate instanceof Date ? examDate.toISOString() : examDate).slice(0, 10) : null;
  const daysToExam = exam ? Math.round((utc(exam) - utc(date)) / 864e5) : null;
  const late = minutes >= s || minutes < r;
  const mode = daysToExam != null && daysToExam < 0 ? "passed" : late ? "late" : daysToExam === 0 ? "examday" : daysToExam === 1 && minutes >= EVENING_FROM ? "eve" : "normal";
  // The exam eve's timed items, each marked past, now or next.
  const at = [["review", EVENING_FROM], ["prepare", s - 30], ["stop", s]];
  const timeline = at.map(([key, m], i) => { const end = i + 1 < at.length ? at[i + 1][1] : 24 * 60;
    return { key, at: hhmm(m), state: minutes >= end || (late && key !== "stop") ? "past" : minutes >= m ? "now" : "next" }; });
  return { zone, calendarDate: date, studyDate: study, minutes, daysToExam, flag: examFlag(daysToExam), mode, newTasks: mode === "normal" || mode === "eve", stopAt: hhmm(s), rolloverAt: hhmm(r), timeline };
}

// Milliseconds until the next moment the view can change (rollover, 18:00, the stop time or midnight), so a page can re-render then.
export function nextChange(now, timezone, rollover = DEFAULT_ROLLOVER, stop = DEFAULT_STOP) {
  const { minutes } = localClock(now, timezone), marks = [0, hourOf(rollover, DEFAULT_ROLLOVER, 0, 12) * 60, EVENING_FROM, hourOf(stop, DEFAULT_STOP, 19, 23) * 60, 24 * 60];
  const next = marks.filter(m => m > minutes).sort((a, b) => a - b)[0] ?? 24 * 60, sec = new Date(+now).getUTCSeconds() * 1000 + new Date(+now).getUTCMilliseconds();
  return Math.max(1000, (next - minutes) * 60_000 - sec);
}

// The learner's calendar day as two instants: its start, and the next midnight, when a daily allowance resets.
export function dayBounds(now, zone) {
  const n = +now, { minutes } = localClock(n, zone), start = n - minutes * 60_000 - (n % 60_000);
  return { start, reset: start + 864e5 };
}

// The instant at which a study day opens: its date at the rollover hour, on the learner's own clock. The offset is read twice, because a clock change may fall between.
export function studyDayStart(date, zone, rollover = DEFAULT_ROLLOVER) {
  const local = utc(date) + hourOf(rollover, DEFAULT_ROLLOVER, 0, 12) * 36e5;
  const shown = at => { const c = localClock(at, zone); return utc(c.date) + c.minutes * 60_000; };
  let at = local; for (let i = 0; i < 2; i++) at -= shown(at) - local;
  return at;
}
