// The steps of one upload as a LangGraph graph: extract, group, summarise_quiz (once for each group), check, tag, save.
// Each step ends in a checkpoint in MongoDB under the upload's id, so work that stopped (a crash, a spent allowance) goes on from the step it
// stopped in. The state holds no study material: only page ranges, sizes, hashes and outcomes. What the steps do is given by index.js.
process.env.LANGSMITH_TRACING = process.env.LANGCHAIN_TRACING_V2 = "false"; // LangChain can report runs to an outside service; nothing here may
import { Annotation, END, MemorySaver, START, StateGraph } from "@langchain/langgraph"; import { MongoDBSaver } from "@langchain/langgraph-checkpoint-mongodb";

export const STEPS = ["extract", "group", "summarise_quiz", "check", "tag", "save"];
const KEEP_SECONDS = 30 * 86400; // checkpoints go 30 days after they were last written

// The learner's database where there is one; memory in tests that run without it.
const memory = new MemorySaver();
export function saverFor(connection) {
  let client; try { client = connection.getClient(); } catch { client = null; }
  if (!client?.appendMetadata || !connection.db) return memory;
  return new MongoDBSaver({ client, dbName: connection.db.databaseName, checkpointCollectionName: "graph_checkpoints", checkpointWritesCollectionName: "graph_writes", ttl: KEEP_SECONDS });
}

const State = Annotation.Root({
  file: Annotation(),     // { unit, total, cut }: what is known of the file beside its pages
  groups: Annotation({ reducer: (_, now) => now, default: () => [] }), // [{ from, to, chars, key, base, start, end, cards, done, error }]; kept for a later run, so that a group once cut in half stays so
  tags: Annotation(),     // the syllabus unit of each card, in order
  stopped: Annotation(),  // "choose" or "confirm" when the learner has to answer first
  log: Annotation({ reducer: (old, more) => (more === null ? [] : [...old, ...more]), default: () => [] }), // [{ step, at, ms, group, ok }]
});

// steps: { extract, group, summarise_quiz(state, i), check, tag, save }. Each returns the part of the state it changes.
export function pipeline(steps, checkpointer) {
  const tried = new Set(); // the keys of the groups tried in this run: one that failed is tried once a run, and again when the learner asks
  const next = s => s.groups.findIndex((g, i) => !g.done && !tried.has(g.key));
  const timed = (step, work) => async s => {
    const i = step === "summarise_quiz" ? next(s) : -1, at = Date.now(), out = (await work(s, i)) || {};
    if (i >= 0) tried.add(s.groups[i].key);
    return { ...out, log: [{ step, at: new Date(at).toISOString(), ms: Date.now() - at, ...(i >= 0 && { group: i + 1, ok: !!out.groups[i].done }) }] };
  };
  const after = s => (next(s) >= 0 ? "summarise_quiz" : s.groups.some(g => g.done) ? "check" : END);
  let g = new StateGraph(State); for (const step of STEPS) g = g.addNode(step, timed(step, steps[step]));
  return g.addEdge(START, "extract").addConditionalEdges("extract", s => (s.stopped ? END : "group"), ["group", END])
    .addConditionalEdges("group", after, ["summarise_quiz", "check", END]).addConditionalEdges("summarise_quiz", after, ["summarise_quiz", "check", END])
    .addEdge("check", "tag").addEdge("tag", "save").addEdge("save", END).compile({ checkpointer });
}
const at = id => ({ configurable: { thread_id: String(id) }, recursionLimit: 200 });

// Goes on from the last checkpoint where the work stopped part-way; otherwise starts afresh. Returns the last state.
// fits(state) says whether what was held still matches the file: after a change of language or text the work starts again.
export async function runPipeline(graph, id, fits = () => true) {
  const held = await graph.getState(at(id)), resume = held.next?.length > 0 && (await fits(held.values));
  return graph.invoke(resume ? null : { tags: null, stopped: null, log: null }, at(id));
}

// What the checkpoints say about one upload, for the timeline on Materials.
export async function timeline(checkpointer, id) {
  const tuple = await checkpointer.getTuple(at(id)); if (!tuple) return null;
  const v = tuple.checkpoint.channel_values, log = v.log || [], groups = v.groups || [];
  return { steps: STEPS.map(step => { const rows = log.filter(x => x.step === step); return { step, done: rows.length > 0 && (step !== "summarise_quiz" || groups.every(g => g.done || g.error)), ms: rows.reduce((n, x) => n + x.ms, 0) }; }),
    groups: groups.map(({ from, to, chars, done, error }) => ({ from, to, chars, done: !!done, ...(error && !done && { error }) })), stopped: v.stopped || null };
}
