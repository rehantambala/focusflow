import test from "node:test"; import assert from "node:assert/strict";
import { SYLLABUS_IDS, loadSyllabus, validateSyllabus } from "../study/syllabus.js";

test("JEE Main Paper 1 has 54 units: 20 physics, 20 chemistry, 14 mathematics", () => {
  const s = loadSyllabus("jee_main.2027"), count = id => s.units.filter(u => u.subject === id).length;
  assert.deepEqual([s.units.length, count("physics"), count("chemistry"), count("mathematics")], [54, 20, 20, 14]);
  assert.ok(s.units.every(u => u.weight === null)); // no official weighting is published in the document
});

test("GATE CS has four General Aptitude units and the ten technical sections", () => {
  const s = loadSyllabus("gate_cs.2027"), of = id => s.units.filter(u => u.subject === id);
  assert.deepEqual([of("ga").length, of("cs").length, s.units.length], [4, 10, 14]);
  assert.deepEqual(of("ga").map(u => u.name), ["Verbal Aptitude", "Quantitative Aptitude", "Analytical Aptitude", "Spatial Aptitude"]);
  assert.equal(of("cs")[0].name, "Engineering Mathematics"); assert.equal(of("cs").at(-1).name, "Computer Networks");
});

test("titles are in sentence case with the spelling corrected, and names stay as printed", () => {
  const units = loadSyllabus("jee_main.2027").units, u = id => units.find(x => x.id === id);
  assert.deepEqual([u("jee-math-08").name, u("jee-math-08").title], ["INTEGRAL CALCULAS", "Integral calculus"]);
  assert.deepEqual([u("jee-math-09").name, u("jee-math-09").title], ["DIFFRENTIAL EQUATIONS", "Differential equations"]);
  assert.equal(u("jee-chem-17").heading, "ALCOHOLS, PHENOLS AND ETHERS"); assert.ok(u("jee-chem-17").topics.every(t => !t.startsWith("ALCOHOLS")));
});

test("no topic has an unreadable glyph, a placeholder or a list number", () => {
  const ordinary = /^[\x20-\x7E\u2010-\u2014\u2018\u2019\u201C\u201D\u2212\u00B0\u0394]+$/;
  for (const id of SYLLABUS_IDS) for (const u of loadSyllabus(id).units) for (const t of [u.name, u.title, ...u.topics]) {
    assert.match(t, ordinary, `${u.id}: ${t}`); assert.ok(!t.includes("[symbol]") && !/^\d{1,2}[.)]\s|\s\d{1,2}\. [A-Z]/.test(t), `${u.id}: ${t}`); }
});

test("an unknown id or a path is refused", () => {
  assert.deepEqual(SYLLABUS_IDS, ["gate_cs.2027", "jee_main.2027"]);
  assert.throws(() => loadSyllabus("../package"), /no file/);
});

test("a damaged file is refused", () => {
  const good = loadSyllabus("gate_cs.2027"), bad = change => { const s = structuredClone(good); change(s); return () => validateSyllabus(s); };
  assert.throws(bad(s => { s.sources[0].url = "a friend"; }), /https/);
  assert.throws(bad(s => { s.sources.pop(); }), /no source/);
  assert.throws(bad(s => { delete s.units[0].title; }), /title/);
  assert.throws(bad(s => { s.units[1].id = s.units[0].id; }), /repeated/);
  assert.throws(bad(s => { s.units[0].topics = []; }), /topics/);
  assert.throws(bad(s => { s.units[0].subject = "history"; }), /subject/);
  assert.throws(bad(s => { s.units[0].weight = -1; }), /weight/);
});
