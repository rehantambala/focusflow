"""Measures the local topic tagger on the code-made cards in tagging_cards.py. No call to Gemini is made.

    agents/.venv/bin/python tests/fixtures/measure_tagging.py          # the held-out cards, with the thresholds in agents/tagger.py
    agents/.venv/bin/python tests/fixtures/measure_tagging.py --tune   # the tuning cards, over a range of thresholds
"""
import json, os, resource, sys, time

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path[:0] = [HERE, os.path.join(ROOT, "agents")]
import tagger
from tagging_cards import HELD, TUNE, JEE, GATE

UNITS = {s: [{k: u[k] for k in ("id", "title", "topics")} for u in json.load(open(os.path.join(ROOT, "server/syllabus", s + ".json"), encoding="utf-8"))["units"]] for s in (JEE, GATE)}


def run(files):
    rows, times = [], []
    for f in files:
        began = time.perf_counter()
        ranked = tagger.rank(UNITS[f["syllabus"]], [{"card": i, "topic": c["topic"], "q": c["q"]} for i, c in enumerate(f["cards"])])
        times.append(time.perf_counter() - began)
        rows += [{**r, "unit": c["unit"], "topic": c["topic"], "file": f["name"]} for r, c in zip(ranked, f["cards"])]
    return rows, times


def line(rows):
    fits, kept = [r for r in rows if r["unit"]], [r for r in rows if tagger.sure(r)]
    right, files = sum(r["topicId"] == r["unit"] for r in kept), {r["file"] for r in rows}
    asked = {r["file"] for r in rows if not tagger.sure(r)}
    share = lambda a, b: f"{a}/{b} ({100 * a / b:.0f}%)" if b else "0/0"
    return (f"nearest unit right {share(sum(r['topicId'] == r['unit'] for r in fits), len(fits))}; tagged here and right {share(right, len(rows))}; tagged here and wrong {share(len(kept) - right, len(rows))}; "
            f"to the fallback {share(len(rows) - len(kept), len(rows))}; files needing the fallback {share(len(asked), len(files))}")


began = time.perf_counter(); tagger.embedder(); print(f"load {time.perf_counter() - began:.2f} s")
for s in UNITS:
    began = time.perf_counter(); tagger.unit_vectors(UNITS[s], tagger.embedder()); print(f"units of {s}: {time.perf_counter() - began:.2f} s, once a process")
if "--tune" in sys.argv:
    rows, _ = run(TUNE)
    for tagger.MARGIN in (0, .005, .0075, .01, .0125, .015, .02):
        for tagger.FLOOR in (0, .85, .86, .87, .88):
            print(f"margin {tagger.MARGIN} floor {tagger.FLOOR}: {line(rows)}")
else:
    for name, files in HELD.items():
        rows, times = run(files)
        print(f"\n{name}: {len(rows)} cards, {len(files)} files. {line(rows)}; {1000 * sum(times) / len(times):.0f} ms a file (slowest {1000 * max(times):.0f})")
        for r in rows:
            if tagger.sure(r) and r["topicId"] != r["unit"]: print(f"  wrong: {r['topic']} -> {r['topicId']}, should be {r['unit'] or 'none'}")
print(f"\npeak memory of this process {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / (1e6 if sys.platform == 'darwin' else 1e3):.0f} MB")
