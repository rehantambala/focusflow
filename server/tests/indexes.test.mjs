// Every collection that holds a person's rows can find them by the person. Read from the schemas, so no database is needed.
process.env.FOCUSFLOW_TEST = "1"; process.env.JWT_SECRET = "test-secret-".repeat(4);
import test from "node:test"; import assert from "node:assert/strict"; import mongoose from "mongoose"; await import("../index.js");
const owned = Object.values(mongoose.models).flatMap(M => { const field = ["user", "userId"].find(f => M.schema.path(f)); return field ? [[M.modelName, field, M.schema.indexes()]] : []; });
const leads = (indexes, ...fields) => indexes.some(([keys, o]) => !o.partialFilterExpression && fields.every((f, i) => Object.keys(keys)[i] === f));
test("every model with a user field has an index that starts with it", () => {
  assert.ok(owned.length >= 10, `${owned.length} models`); for (const [name, field, indexes] of owned) assert.ok(leads(indexes, field), `${name} has no index that starts with ${field}`);
});
test("the queries that filter or sort further have an index for it", () => {
  const of = name => owned.find(x => x[0] === name)[2];
  for (const [name, ...fields] of [["Deck", "user", "status"], ["Material", "user", "deck"], ["Attempt", "user", "at"], ["Attempt", "user", "attempt"], ["Attempt", "user", "deck", "qIndex"], ["Score", "user", "at"], ["Score", "user", "attempt"], ["AgentCall", "user", "hash"], ["AgentCall", "user", "at"], ["AgentCall", "user", "deck"], ["Report", "user", "deck"]]) assert.ok(leads(of(name), ...fields), `${name}: ${fields.join(", ")}`);
});
