// The mistake notebook: what an entry may hold, and when a question comes back. No database, clock or model.
import { shiftDate, studyDate, studyDayStart, todayView } from "../../shared/studyday.js";
import { oid } from "../core/security.js";

export const CAUSES = ["concept", "formula", "careless", "misread"], NOTE_MAX = 200, TO_CLEAR = 2;
// The first retry is the next study day. After one right answer the second is three study days later.
export const RETRY_DAYS = [1, 3];
// The learner's older tags on a wrong answer, where they say the same thing. "I guessed" is not a cause.
export const CAUSE_OF_TAG = { "did-not-know": "concept", "missing-knowledge": "concept", misconception: "concept", misread: "misread", slip: "careless" };

// A question has no id of its own: it is named by its material and its place in it.
export const questionIdOf = (deck, i) => `${deck}:${i}`;
export function readQuestionId(v) {
  const m = typeof v === "string" && /^([a-f0-9]{24}):(\d{1,4})$/i.exec(v);
  return m && oid(m[1]) ? { deck: m[1].toLowerCase(), i: Number(m[2]) } : null;
}
const clock = me => [me?.timezone, me?.rolloverHour ?? undefined];
export const retryAt = (streak, now, me) => new Date(studyDayStart(shiftDate(studyDate(now, ...clock(me)), RETRY_DAYS[streak]), ...clock(me)));
// What one more answer does to an entry. Right twice in a row clears it; a wrong answer starts it again.
export function afterAnswer({ correctStreak = 0 }, correct, now, me) {
  if (!correct) return { correctStreak: 0, clearedAt: null, retryAt: retryAt(0, now, me) };
  const streak = Math.min(TO_CLEAR, correctStreak + 1);
  return streak === TO_CLEAR ? { correctStreak: streak, clearedAt: new Date(now) } : { correctStreak: streak, clearedAt: null, retryAt: retryAt(streak, now, me) };
}
// Due once its study day has opened, and not between the stop time and the start of the next study day.
export const isDue = (entry, now, me) => !entry.clearedAt && +entry.retryAt <= +now && todayView({ now, timezone: me?.timezone, rollover: me?.rolloverHour, stop: me?.stopHour }).mode !== "late";
// The start of the learner's week: Monday, when that study day opens.
export function weekStart(now, me) {
  const today = studyDate(now, ...clock(me)), back = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7;
  return new Date(studyDayStart(shiftDate(today, -back), ...clock(me)));
}
// The note: undefined when none was sent, null when it cannot be kept.
export function readNote(v) {
  if (v === undefined) return undefined;
  return typeof v === "string" && v.trim().length <= NOTE_MAX ? v.replace(/\p{Cc}+/gu, " ").replace(/\s+/g, " ").trim() : null;
}
// The question an entry is about. Reading a file again can move a question, so its words are checked; null when it is gone.
export function questionAt(mcqs, i, text) {
  const list = mcqs || [], same = m => String(m?.q ?? "").slice(0, 600) === text;
  if (text === undefined ? list[i] : same(list[i])) return i;
  const at = list.findIndex(same); return at < 0 ? null : at;
}
