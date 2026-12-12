import test from "node:test"; import assert from "node:assert/strict";
import { SYLLABUS_IDS, loadSyllabus, validateSyllabus } from "../syllabus.js";

test("JEE Main Paper 1 has 54 units: 20 physics, 20 chemistry, 14 mathematics", () => {
  const s = loadSyllabus("jee_main.2027"), count = id => s.units.filter(u => u.subject === id).length;
  assert.deepEqual([s.units.length, count("physics"), count("chemistry"), count("mathematics")], [54, 20, 20, 14]);
  assert.ok(s.units.every(u => u.weight === null)); // no official weighting is published in the document
});

test("GATE CS has the ten sections of the document", () => {
  const s = loadSyllabus("gate_cs.2027");
  assert.equal(s.units.length, 10); assert.equal(s.units[0].name, "Engineering Mathematics"); assert.equal(s.units.at(-1).name, "Computer Networks");
});

test("an unknown id or a path is refused", () => {
  assert.deepEqual(SYLLABUS_IDS, ["gate_cs.2027", "jee_main.2027"]);
  assert.throws(() => loadSyllabus("../package"), /no file/);
});

test("a damaged file is refused", () => {
  const good = loadSyllabus("gate_cs.2027"), bad = change => { const s = structuredClone(good); change(s); return () => validateSyllabus(s); };
  assert.throws(bad(s => { s.source = "a friend"; }), /https/);
  assert.throws(bad(s => { s.units[1].id = s.units[0].id; }), /repeated/);
  assert.throws(bad(s => { s.units[0].topics = []; }), /topics/);
  assert.throws(bad(s => { s.units[0].subject = "history"; }), /subject/);
  assert.throws(bad(s => { s.units[0].weight = -1; }), /weight/);
});
