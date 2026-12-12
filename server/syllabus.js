// The syllabus files in server/syllabus are copied from official documents. This reads and checks them, and nothing adds to them.
import { readFileSync, readdirSync } from "node:fs";

const DIR = new URL("./syllabus/", import.meta.url);
const text = v => typeof v === "string" && v.trim().length > 0;

export function validateSyllabus(s) {
  const fail = why => { throw new Error("Syllabus: " + why); };
  if (!text(s?.exam) || !Number.isInteger(s.year)) fail("exam and year are required");
  if (!s.sources?.length || !s.sources.every(x => text(x.url) && x.url.startsWith("https://") && x.subjects?.length)) fail("each source needs an https address and its subjects");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.retrievedOn)) fail("retrievedOn must be a date");
  if (!s.subjects?.length || !s.subjects.every(x => text(x.id) && text(x.name))) fail("subjects need an id and a name");
  if (!s.units?.length) fail("there are no units");
  const subjects = new Set(s.subjects.map(x => x.id)), seen = new Set();
  for (const id of subjects) if (!s.sources.some(x => x.subjects.includes(id))) fail(`no source is given for ${id}`);
  for (const u of s.units) {
    if (!text(u.id) || seen.has(u.id)) fail(`unit id missing or repeated: ${u.id}`);
    seen.add(u.id);
    if (!text(u.name) || !text(u.title) || !subjects.has(u.subject)) fail(`${u.id}: name, title or subject is wrong`);
    if (!Array.isArray(u.topics) || !u.topics.length || !u.topics.every(text)) fail(`${u.id}: topics are missing`);
    if (!(u.weight === null || (Number.isFinite(u.weight) && u.weight > 0))) fail(`${u.id}: weight must be null or above zero`);
  }
  return s;
}

export const SYLLABUS_IDS = readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => f.slice(0, -5)).sort();
const cache = new Map();
export function loadSyllabus(id) {
  if (!SYLLABUS_IDS.includes(id)) throw new Error(`Syllabus: there is no file for ${id}`); // the id is matched against the directory, never used as a path
  if (!cache.has(id)) cache.set(id, validateSyllabus(JSON.parse(readFileSync(new URL(id + ".json", DIR), "utf8"))));
  return cache.get(id);
}
