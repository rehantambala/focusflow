// What the study-plan form sends, and the feasibility report in plain words. Pure, so it can be tested.
export const RATINGS = [[0, "Not studied"], [1, "Started"], [2, "Fair"], [3, "Confident"]];
export const DEADLINES = [["exam", "My exam date"], ["at", "An exam date and time"], ["within", "A goal in hours or days"]];

export function rebuildBody({ syllabus, mode, at, amount, unit, hoursPerDay, hoursPerTopic }) {
  const body = { syllabus, hoursPerDay: Number(hoursPerDay), hoursPerTopic: Number(hoursPerTopic) };
  if (mode === "at") {
    if (!at) throw new Error("Choose the date and time of your exam.");
    body.at = new Date(at).toISOString();
  }
  if (mode === "within") {
    if (!(Number(amount) > 0)) throw new Error("Say how many hours or days you have.");
    body.within = { [unit]: Number(amount) };
  }
  return body;
}

export const modeOf = s => (s.within ? "within" : s.at ? "at" : "exam");

const hours = n => `${n} ${n === 1 ? "hour" : "hours"}`;
// The shortfall is always stated, including when it is nothing.
export function verdict(f) {
  return f.shortfallHours > 0
    ? `There is not enough time for every topic. You are ${hours(f.shortfallHours)} short, and ${f.deferred.length} of ${f.topics} topics are left out.`
    : `Everything fits: all ${f.topics} topics have time in the plan.`;
}
export const figures = f => [["Hours needed", f.hoursNeeded], ["Hours available", f.hoursAvailable], ["Shortfall", f.shortfallHours]];
