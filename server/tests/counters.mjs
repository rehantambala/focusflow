// A stand-in for the Allowance collection, for the tests that run without a database. Each operation finishes in one step, as an update of one document does in MongoDB.
// Whether the real queries behave so is tested against a real mongod in allowance.test.mjs.
const holds = (row, filter) => Object.entries(filter).every(([k, want]) => (want instanceof Date || typeof want !== "object" ? +new Date(row[k]) === +new Date(want) || row[k] === want
  : Object.entries(want).every(([op, v]) => ({ $lt: row[k] < v, $lte: row[k] <= v, $gt: row[k] > v })[op])));
const apply = (row, { $inc = {}, $set = {} }) => { Object.assign(row, $set); for (const [k, v] of Object.entries($inc)) row[k] = (row[k] || 0) + v; };
export function standInCounters(Allowance) {
  const rows = new Map(), find = f => { const row = rows.get(f._id); return row && holds(row, f) ? row : null; }, answer = v => ({ lean: async () => v() });
  Allowance.updateOne = async (f, u) => { const row = find(f); if (row) apply(row, u); return {}; };
  Allowance.findOne = f => answer(() => { const row = find(f); return row && { ...row }; });
  Allowance.findOneAndUpdate = (f, u, { upsert } = {}) => answer(() => { let row = find(f);
    if (!row) { if (!upsert) return null; if (rows.has(f._id)) throw Object.assign(new Error("dup"), { code: 11000 }); rows.set(f._id, row = { _id: f._id, ...u.$setOnInsert }); }
    apply(row, u); return { ...row }; });
  // spend: sets a person's day as if these calls had been made.
  return { rows, spend: (key, used, tried = used) => rows.set(key, { _id: key, used, tried, resetAt: new Date(Date.now() + 36e5), startedAt: new Date() }) };
}
// The totals the database counts from stored answers (study/tallies.js), made here from the rows a test's own find() gives: one group for each row. storedanswers.test.mjs checks the real ones.
export function standInAnswers(Attempt, Result) {
  const DAY = 864e5; Attempt.countDocuments = Result.countDocuments = async () => 0;
  Attempt.aggregate = async () => (await Attempt.find({})).map(a => ({ topic: a.topic, right: a.right, certainty: a.certainty, errorType: a.errorType, n: 1, weight: 0.5 ** ((Date.now() - +(a.at ?? Date.now())) / (14 * DAY)) }));
  Result.aggregate = async stages => (!stages.some(s => s.$set?.week) ? [] : (await Result.find({})).map(x => ({ topic: x.topic, correct: x.correct, total: x.total, confidentWrong: x.confidentWrong, last: x.at, week: Math.floor((Date.now() - +x.at) / (7 * DAY)) })));
}
