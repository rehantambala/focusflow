// The timetable, worked out in code: no model is called and the same input always gives the same plan.
// plan(topics, mastery, now, deadline, settings) returns { days, feasibility }. It reads no clock, file or database.
import { table } from "../core/security.js";
export class PlannerError extends Error {}

const DAY_MS = 864e5, HOUR_MS = 36e5;
export const MAX_DAYS_AHEAD = 1830; // the furthest goal or exam date a plan is made for
// Our own starting figures, not taken from any study of how long a topic needs. Every one can be changed through settings.
export const DEFAULTS = Object.freeze({
  hoursPerDay: 3, hoursPerTopic: 3, revisionShare: 0.2, // a topic known perfectly still gets this share of its hours, for revision
  blockMinutes: 60, revisionMinutes: 30, mockMinutes: 60, mockEvery: 3, maxDays: 60, timezone: "Asia/Kolkata",
});

// Phases by days left (our defaults): over 90 build; 30 to 90 consolidate; 7 to under 30 revise and mock; under 7 light revision.
export const phaseOf = daysLeft => (daysLeft > 90 ? "build" : daysLeft >= 30 ? "consolidate" : daysLeft >= 7 ? "revise" : "light");

// A deadline is a date and time, or a short goal: { within: { value: 6, unit: "hours" } }. A goal in hours is studied straight through,
// so the daily limit does not apply to it; a goal in days or an exam date is shared out at hoursPerDay.
export function resolveDeadline(deadline, now) {
  if (deadline?.within) {
    const { value, unit } = deadline.within, limit = new Map([["hours", 720], ["days", MAX_DAYS_AHEAD]]).get(unit);
    if (!limit || !Number.isFinite(value) || value <= 0 || value > limit) throw new PlannerError("Give the goal as a number of hours (up to 720) or days (up to 1830).");
    return { at: new Date(+now + value * (unit === "hours" ? HOUR_MS : DAY_MS)), hourly: unit === "hours" };
  }
  const bare = typeof deadline === "string" || deadline instanceof Date; // a string has an "at" method of its own
  const at = new Date((bare ? deadline : deadline?.at) ?? NaN);
  if (Number.isNaN(+at)) throw new PlannerError("That deadline could not be read.");
  return { at, hourly: !bare && !!deadline?.hourly };
}

// Mastery from 0 to 1 per topic: marked answers tagged with the topic if there are any, else the learner's own rating from 0 to 3, else 0.
export function masteryFrom(topics, attempts = [], ratings = {}) {
  const key = s => String(s ?? "").trim().toLowerCase(), seen = new Map(), rated = new Map(Object.entries(ratings));
  for (const a of attempts) { const o = seen.get(key(a.topic)) || { correct: 0, total: 0 }; o.correct += a.correct; o.total += a.total; seen.set(key(a.topic), o); }
  return table(topics.map(t => { const hit = seen.get(key(t.id)) || seen.get(key(t.name));
    const value = hit?.total ? hit.correct / hit.total : (rated.get(t.id) ?? 0) / 3;
    return [t.id, Math.min(1, Math.max(0, value))]; }));
}

const round1 = n => Math.round(n * 10) / 10;
// startDate, when given, is the learner's study date: before their rollover hour that is still yesterday.
const addDate = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);
const dateIn = (ms, timezone) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date(ms));
const reasonFor = (m, again) => (again ? "A further pass, to keep this fresh." : m >= 0.75 ? "Revision of a topic you know well." : m > 0 ? "One of the topics you know less well." : "No evidence yet that you know this, so it comes early.");

export function plan(topics, mastery, now, deadline, settings = {}) {
  const s = { ...DEFAULTS, ...settings }, { at, hourly } = resolveDeadline(deadline, now), left = Math.max(0, at - now), daysLeft = left / DAY_MS;
  // The days there are to study in. A goal in hours is one sitting.
  const slots = [];
  for (let i = 0, n = hourly ? Math.min(1, left) : Math.ceil(left / DAY_MS); i < n; i++) {
    const open = hourly ? left : Math.min(DAY_MS, left - i * DAY_MS), capacity = Math.round((hourly ? open : Math.min(s.hoursPerDay * HOUR_MS, open)) / 6e4); // rounded: a 6-hour goal read a moment after it was set is still 360 minutes
    const phase = phaseOf((left - i * DAY_MS) / DAY_MS), mock = phase === "revise" && i % s.mockEvery === s.mockEvery - 1 && capacity >= s.mockMinutes * 2 ? s.mockMinutes : 0;
    slots.push({ date: s.startDate ? addDate(s.startDate, i) : dateIn(+now + i * DAY_MS, s.timezone), phase, capacity, mock });
  }
  const available = slots.reduce((n, d) => n + d.capacity - d.mock, 0);

  const known = new Map(Object.entries(mastery)), studied = new Map(Object.entries(s.studied || {})); // by topic, which may be the learner's own words
  const all = topics.map((t, order) => {
    const m = known.get(t.id) ?? 0, weight = t.weight ?? 1; // topics without a published weight count as equal
    const full = s.hoursPerTopic * 60 * weight * (s.revisionShare + (1 - s.revisionShare) * (1 - m));
    return { ...t, order, m, weight, need: Math.max(0, Math.round(full - (studied.get(t.id) || 0))) };
  });
  const needed = all.reduce((n, t) => n + t.need, 0);

  // If there is not enough time, topics are put off, the best known first, until the rest fits. One topic always stays.
  const kept = new Set(all.filter(t => t.need > 0)), deferred = [];
  let load = needed;
  for (const t of [...kept].sort((a, b) => b.m - a.m || a.weight - b.weight || b.order - a.order)) {
    if (load <= available || (kept.size === 1 && available > 0)) break;
    kept.delete(t); deferred.push(t); load -= t.need;
  }

  // Least known first, then heaviest; among equals the subjects take turns.
  const turn = table(), ranked = all.map(t => ({ ...t, turn: (turn[t.subject] = (turn[t.subject] || 0) + 1) }))
    .sort((a, b) => a.m - b.m || b.weight - a.weight || a.turn - b.turn || a.order - b.order);
  const keptIds = new Set([...kept].map(t => t.id)), putOff = new Set(deferred.map(t => t.id));
  let queue = ranked.filter(t => keptIds.has(t.id)).map(t => ({ t, left: t.need, again: false }));
  const revision = ranked.filter(t => !putOff.has(t.id)), started = new Set(), days = [];

  for (const slot of slots.slice(0, s.maxDays)) {
    if (!all.length) break;
    let room = slot.capacity - slot.mock;
    const tasks = new Map(), held = [];
    while (room >= 10) {
      if (!queue.length) {
        if (held.length) queue = held.splice(0);
        else queue = revision.map(t => ({ t, left: s.revisionMinutes, again: true }));
        if (!queue.length) break;
      }
      const item = queue.shift(), minutes = Math.min(s.blockMinutes, room, Math.max(item.left, 10));
      const kind = slot.phase === "light" || (slot.phase === "build" && !started.has(item.t.id)) ? "read" : "cards";
      const earlier = tasks.get(item.t.id);
      if (earlier) earlier.minutes += minutes;
      else tasks.set(item.t.id, { topicId: item.t.id, topic: item.t.title || item.t.name, kind, minutes, reason: reasonFor(item.t.m, item.again) });
      started.add(item.t.id); room -= minutes; item.left -= minutes;
      if (item.left > 0) held.push(item); // the rest of this topic waits, so that a day covers more than one
    }
    queue = [...held, ...queue];
    const list = [...tasks.values()];
    if (slot.mock) list.push({ topicId: null, topic: "All topics", kind: "test", minutes: slot.mock, reason: "A mixed test shows what to move forward." });
    days.push({ date: slot.date, phase: slot.phase, minutes: list.reduce((n, x) => n + x.minutes, 0), tasks: list });
  }

  const short = Math.max(0, needed - available);
  return { days, feasibility: {
    deadline: at.toISOString(), daysLeft: round1(daysLeft), phase: phaseOf(daysLeft), topics: all.length,
    hoursNeeded: round1(needed / 60), hoursAvailable: round1(available / 60), shortfallHours: short ? Math.max(0.1, round1(short / 60)) : 0, feasible: short === 0,
    deferred: deferred.map(t => ({ id: t.id, topic: t.title || t.name, hours: round1(t.need / 60), mastery: round1(t.m),
      reason: t.m > 0 ? "There is not time for everything, and you know this one better than the topics kept." : "There is not time for everything, and this one comes later in the order." })),
    assumptions: { hoursPerDay: hourly ? null : s.hoursPerDay, hoursPerTopic: s.hoursPerTopic, note: "These are FocusFlow's default estimates, not measured figures." },
  } };
}
