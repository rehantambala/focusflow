// What the study-plan form sends, and the feasibility report in plain words. Pure, so it can be tested.
import { t, tn } from "./i18n.js";
export const RATINGS = [[0, "Not studied"], [1, "Started"], [2, "Fair"], [3, "Confident"]];
export const DEADLINES = [["exam", "My exam date"], ["at", "An exam date and time"], ["within", "A goal in hours or days"]];

export function rebuildBody({ syllabus, mode, at, amount, unit, hoursPerDay, hoursPerTopic }) {
  const body = { syllabus, hoursPerDay: Number(hoursPerDay), hoursPerTopic: Number(hoursPerTopic) };
  if (mode === "at") {
    if (!at) throw new Error(t("Choose the date and time of your exam."));
    body.at = new Date(at).toISOString();
  }
  if (mode === "within") {
    if (!(Number(amount) > 0)) throw new Error(t("Say how many hours or days you have."));
    body.within = { value: Number(amount), unit };
  }
  return body;
}

export const modeOf = s => (s.within ? "within" : s.at ? "at" : "exam");
// The saved goal as the form's two fields.
export const goalOf = s => ({ amount: s.within?.value ?? "", unit: s.within?.unit ?? "days" });

// The shortfall is always stated, including when it is nothing.
export function verdict(f) {
  if (!f.topics) return t("There are no topics to plan yet. Add material or choose a syllabus.");
  return f.shortfallHours > 0
    ? t("There is not enough time for every topic. You are {hours} short, and {left} of {topics} topics are left out.", { hours: tn(f.shortfallHours, "{n} hour", "{n} hours"), left: f.deferred.length, topics: f.topics })
    : t("Everything fits: all {topics} topics have time in the plan.", { topics: f.topics });
}
export const figures = f => [[t("Hours needed"), f.hoursNeeded], [t("Hours available"), f.hoursAvailable], [t("Shortfall"), f.shortfallHours]];
