// Counting stored answers inside the database, so that a request reads a few totals and not every answer an account has given. These are only the
// pipelines: index.js runs them. The account id must be an ObjectId, because an aggregation does not convert it.
import { ANALYSIS } from "./analyst.js";
const DAY = 864e5, flat = (...names) => Object.fromEntries(names.map(n => [n, `$_id.${n}`]));

// Answers grouped by what the analyst looks at. A question left blank in a paper is not an answer, so it says nothing about its topic. weight: each answer counts half as much after each half-life, as in analyst.js. The groups come in the order in which each was first answered.
export const answerTotals = (user, now) => [{ $match: { user, outcome: { $ne: "unattempted" } } },
  { $group: { _id: { topic: "$topic", right: "$right", certainty: "$certainty", errorType: "$errorType" }, n: { $sum: 1 }, first: { $min: "$_id" },
    weight: { $sum: { $pow: [0.5, { $divide: [{ $max: [0, { $subtract: [now, { $ifNull: ["$at", now] }] }] }, ANALYSIS.halfLifeDays * DAY] }] } } } },
  { $sort: { first: 1 } }, { $project: { _id: 0, n: 1, weight: 1, ...flat("topic", "right", "certainty", "errorType") } }];
// How many answers were given at each certainty, and how many of them were right.
export const certaintyTotals = user => [{ $match: { user } }, { $group: { _id: { certainty: "$certainty", right: "$right" }, n: { $sum: 1 } } }, { $project: { _id: 0, n: 1, ...flat("certainty", "right") } }];
// Results by topic and week: week 0 is the last seven days, and -1 is everything outside the last `weeks` weeks.
export const topicTotals = (user, now, weeks = 8) => [{ $match: { user } },
  { $set: { week: { $floor: { $divide: [{ $subtract: [now, "$at"] }, 7 * DAY] } } } },
  { $group: { _id: { topic: "$topic", week: { $cond: [{ $and: [{ $gte: ["$week", 0] }, { $lt: ["$week", weeks] }] }, "$week", -1] } }, correct: { $sum: "$correct" }, total: { $sum: "$total" }, confidentWrong: { $sum: "$confidentWrong" }, last: { $max: "$at" } } },
  { $project: { _id: 0, correct: 1, total: 1, confidentWrong: 1, last: 1, ...flat("topic", "week") } }];
// The answers of sessions that were not finished, in the shape of topicTotals. attempts: the ids of those sessions.
export const openTotals = (user, now, attempts, weeks = 8) => [{ $match: { user, attempt: { $in: attempts }, outcome: { $ne: "unattempted" } } },
  { $set: { week: { $floor: { $divide: [{ $subtract: [now, "$at"] }, 7 * DAY] } } } },
  { $group: { _id: { topic: "$topic", week: { $cond: [{ $and: [{ $gte: ["$week", 0] }, { $lt: ["$week", weeks] }] }, "$week", -1] } }, correct: { $sum: { $cond: ["$right", 1, 0] } }, total: { $sum: 1 }, confidentWrong: { $sum: { $cond: [{ $and: [{ $not: ["$right"] }, { $gte: ["$certainty", 2] }] }, 1, 0] } }, last: { $max: "$at" } } },
  { $project: { _id: 0, correct: 1, total: 1, confidentWrong: 1, last: 1, ...flat("topic", "week") } }];
// Every answer by its kind, by who marked it and by whether it was right.
export const markedTotals = user => [{ $match: { user, outcome: { $ne: "unattempted" } } }, { $group: { _id: { kind: "$kind", by: "$by", right: "$right" }, n: { $sum: 1 } } }, { $project: { _id: 0, n: 1, ...flat("kind", "by", "right") } }];
