import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { groups, hasAnswers, level, percent } from "../src/lib/heat.js"; import { PALETTE, contrast } from "../src/theme/tokens.js";

test("five steps, and groups in the syllabus's order with unfiled topics last", () => {
  assert.deepEqual([null, 0, 0.39, 0.4, 0.6, 0.8, 1].map(level), [0, 1, 1, 2, 3, 4, 4]);
  assert.equal(percent(0.333), "33%"); assert.equal(percent(null), "–");
  const g = groups({ syllabus: "x", subjects: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }], units: [{ id: 1, subject: "b" }, { id: 2, subject: "a" }], other: [{ id: "Poetry" }] });
  assert.deepEqual(g.map(x => x.name), ["A", "B", "Topics not filed under a chapter"]);
  assert.equal(groups({ other: [{ id: "T" }] })[0].name, "Your topics"); assert.deepEqual(groups(), []);
});

test("the map has something to show only once a question has been answered", () => {
  assert.equal(hasAnswers(), false); assert.equal(hasAnswers({ syllabus: "x", units: [{ attempts: 0 }, { attempts: 0 }], other: [] }), false);
  assert.equal(hasAnswers({ units: [{ attempts: 0 }, { attempts: 1 }] }), true); assert.equal(hasAnswers({ units: [], other: [{ attempts: 2 }] }), true);
});

// In both themes each step keeps its number readable, and the steps differ in lightness, not only in hue.
test("the heatmap shades pass contrast and are ordered by lightness", () => {
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  for (const [scope, towards] of [["", -1], ['html\\[data-theme="evening"\\] ', 1]]) {
    const hex = name => PALETTE[name.replace(/-(\w)/g, (_, c) => c.toUpperCase())] ?? PALETTE[name.replace("-", "")];
    const shades = [1, 2, 3, 4].map(n => css.match(new RegExp(`(?:^|\\n)${scope}\\.heat \\.l${n}\\{background:var\\(--([\\w-]+)\\);color:var\\(--([\\w-]+)\\)\\}`))).map(m => m && [m[0], hex(m[1]), hex(m[2])]);
    shades.forEach((m, i) => { assert.ok(m, `step ${i + 1}`); assert.ok(contrast(m[2], m[1]) >= 4.5, `${m[2]} on ${m[1]}`); });
    const light = shades.map(m => contrast(m[1], "#000000"));
    light.slice(1).forEach((v, i) => assert.ok((v - light[i]) * towards > 0 && contrast(shades[i][1], shades[i + 1][1]) >= 1.3, `steps ${i + 1} and ${i + 2}`));
  }
});
