// How a learner's rating becomes an FSRS rating. The app stores the rating as a number from 0 to 3 so that reviews already stored stay valid:
// 0 Again, 1 Hard, 2 Good, 3 Easy. Hard was not accepted before; the other three keep their numbers.
import { Rating, default_request_retention, fsrs, generatorParameters } from "ts-fsrs";

export const RATING_OF = { 0: Rating.Again, 1: Rating.Hard, 2: Rating.Good, 3: Rating.Easy };
export const validGrade = g => Number.isInteger(g) && g in RATING_OF;

// The retention a card is scheduled for. Away from the exam it is the library default; over the last RAMP_DAYS days before the exam date it
// rises in a straight line to EXAM_RETENTION, so that cards come back sooner as the exam nears. The two numbers below are our defaults,
// not from research.
export const RETENTION = { base: default_request_retention, exam: 0.95, rampDays: 30 };
const DAY = 864e5;

export function retentionFor(examDate, now = Date.now(), cfg = RETENTION) {
  const exam = examDate === null || examDate === undefined || examDate === "" ? NaN : +new Date(examDate);
  if (!Number.isFinite(exam) || !Number.isFinite(+now)) return cfg.base; // no usable exam date: the library default
  const left = (exam - now) / DAY; // days left, fractional
  if (left >= cfg.rampDays) return cfg.base;
  if (left <= 0) return cfg.exam;
  return Math.round((cfg.base + (cfg.exam - cfg.base) * (cfg.rampDays - left) / cfg.rampDays) * 1e4) / 1e4;
}

// One scheduler for each retention, made when first needed. Fuzz and short-term steps stay as the app has always had them.
const made = new Map();
export function schedulerFor(retention) {
  if (!made.has(retention)) made.set(retention, fsrs(generatorParameters({ enable_fuzz: false, enable_short_term: false, request_retention: retention })));
  return made.get(retention);
}
