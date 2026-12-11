// Numbers about how sure the learner said they were, computed only from stored attempts. Nothing here estimates or invents a value.
// An attempt's `certainty` is the confidence: 1 Guessing, 2 Fairly sure, 3 Certain, and 0 where the learner chose not to say.
export const LEVELS = [1, 2, 3];
export const isLevel = c => LEVELS.includes(c);
const DAY = 864e5;

// Counts over the last `days` days. `rows` are { certainty, right, at }.
export function confidenceSummary(rows, now = Date.now(), days = 7) {
  const from = now - days * DAY, recent = rows.filter(x => x && +new Date(x.at) > from && +new Date(x.at) <= now);
  const stated = recent.filter(x => isLevel(x.certainty)), miss = x => !x.right;
  return {
    days, answers: recent.length, stated: stated.length, notStated: recent.length - stated.length,
    certainMisses: stated.filter(x => x.certainty === 3 && miss(x)).length, // said Certain, and wrong
    sureMisses: stated.filter(x => x.certainty >= 2 && miss(x)).length,      // said Fairly sure or Certain, and wrong
  };
}
