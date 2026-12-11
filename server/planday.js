// One change to one day of the timetable. It is pure: it takes the plan and returns a new plan, or throws a message the learner can read.
// Nothing here counts what was missed. A skipped or moved day is simply a different day.
export const ACTIONS = ["complete", "defer", "shorten", "skip"];
export class PlanError extends Error {}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const sum = tasks => tasks.reduce((n, t) => n + (+t.minutes || 0), 0);
const round5 = n => Math.round(n / 5) * 5;

export function changeDay(plan, { date, action, today, examDate }) {
  if (!plan?.days?.length) throw new PlanError("There is no plan yet. Build it first.");
  if (!ACTIONS.includes(action)) throw new PlanError("That change is not available.");
  if (!DAY.test(String(date))) throw new PlanError("That day could not be read.");
  const next = JSON.parse(JSON.stringify(plan)), i = next.days.findIndex(d => d.date === date);
  if (i < 0) throw new PlanError("That day is not in your plan.");
  const day = next.days[i];
  if (action === "complete") {
    if (date > today) throw new PlanError("A day can be marked complete once it has started.");
    day.status = "done"; day.note = "Complete.";
  } else {
    if (date < today) throw new PlanError("Only today or a later day can be changed.");
    if (action === "shorten") {
      const total = sum(day.tasks || []);
      if (day.rest || !total) throw new PlanError("There is nothing to shorten on a rest day.");
      if (total <= 10) throw new PlanError("This day is already as short as it goes: 10 minutes.");
      const target = Math.max(10, round5(total / 2)), k = target / total;
      day.tasks = day.tasks.map(t => ({ ...t, minutes: Math.max(5, round5(t.minutes * k)) }));
      day.minutes = sum(day.tasks); day.status = "short"; day.note = `Shortened from ${total} minutes.`;
    }
    if (action === "skip") {
      day.rest = true; day.tasks = []; day.minutes = 0; day.status = "skipped"; day.note = "Skipped. Nothing is counted as missed.";
    }
    if (action === "defer") {
      const to = next.days[i + 1];
      if (day.rest || !(day.tasks || []).length) throw new PlanError("There is nothing to move on a rest day.");
      if (!to || to.date !== addDays(date, 1) || (examDate && to.date > examDate)) throw new PlanError("There is no later day before your exam to move this to.");
      to.tasks = [...(to.tasks || []), ...day.tasks.map(t => ({ ...t, reason: t.reason || `Moved from ${date}.` }))];
      to.rest = false; to.minutes = sum(to.tasks); to.note = `Includes work moved from ${date}.`;
      day.rest = true; day.tasks = []; day.minutes = 0; day.status = "deferred"; day.note = `Moved to ${to.date}.`;
    }
  }
  next.edited = true; // a later change to the material no longer rebuilds this plan behind the learner's back
  return next;
}
