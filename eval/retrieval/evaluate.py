"""Retrieval measures over a corpus. Reads index files made by the real ingestion; ranks with agents/notes.py itself. No model call.
usage: evaluate.py <repo> <corpus> <map.json> <out.json>"""
import json, math, os, random, sys, time, hashlib, collections
repo, corpus, mapf, out = sys.argv[1:5]; os.environ["HF_HUB_OFFLINE"] = "1"; sys.path.insert(0, f"{repo}/agents")
import numpy as np, notes, tagger
M = json.load(open(mapf)); held = json.load(open(f"{corpus}/owners.json")); Q = [json.loads(l) for l in open(f"{corpus}/questions.jsonl", encoding="utf-8")]
name = {v: k for k, v in M["docs"].items()}; key = lambda uid: hashlib.sha256(("reader:" + uid).encode()).hexdigest()[:32]
embed = tagger.embedder(); vec = {q["id"]: embed([q["text"]])[0] for q in Q}
TOPN = 20
def run(q, use, top=TOPN):
    o = q["asker"]; allowed = [M["docs"][d] for d in held[o]]
    r = notes.search(key(M["owners"][o]), q["text"], allowed, vector=vec[q["id"]], top=top, use=use)
    docs, score = [], []
    for h in r["hits"]:
        d = name.get(h["deck"], "?")
        if d not in docs: docs.append(d); score.append(h["score"])
    return docs, r
ANSWERABLE = ("lexical", "paraphrase", "near-duplicate", "conflict"); res = {"variants": {}}; leaks = 0; best = {}
for vname, use in (("BM25", ("words",)), ("dense", ("meaning",)), ("hybrid", ("words", "meaning"))):
    rows = collections.defaultdict(list)
    for q in Q:
        docs, r = run(q, use); leaks += sum(d not in held[q["asker"]] for d in docs)
        if vname == "hybrid": best[q["id"]] = {"score": r["hits"][0]["score"] if r["hits"] else 0.0, "docs": docs[:8], "searched": r["searched"]}
        if q["kind"] in ANSWERABLE:
            g = q["gold_documents"][0]; rank = docs.index(g) + 1 if g in docs else None
            rows[q["kind"]].append([rank == 1, bool(rank and rank <= 5), bool(rank and rank <= 10), 1 / rank if rank else 0, 1 / math.log2(rank + 1) if rank and rank <= 10 else 0])
    rows["overall"] = [x for k in ANSWERABLE for x in rows[k]]
    res["variants"][vname] = {k: [round(float(v) * 100, 1) if i < 3 else round(float(v), 3) for i, v in enumerate(np.mean(np.array(x, float), 0))] for k, x in rows.items()}
res["leaks"] = leaks; res["best"] = best
json.dump(res, open(out, "w"), indent=1)
print("leakage count", leaks); print("recall@1 @5 @10 MRR nDCG@10")
for v, t in res["variants"].items():
    for k in (*ANSWERABLE, "overall"): print(f"{v:7}{k:16}", *t[k])
# threshold sweep; the unanswerable and trap questions are split in half by a fixed seed, and so are the answerable ones
no = sorted(q["id"] for q in Q if q["kind"] not in ANSWERABLE); random.Random("calibration 7").shuffle(no); cal, test = set(no[: len(no) // 2]), set(no[len(no) // 2:]); yes = [q["id"] for q in Q if q["kind"] in ANSWERABLE]
print("threshold  false-answer calibration / test  recall loss")
levels = sorted({round(b["score"], 5) for b in best.values()}); levels = levels if len(levels) < 30 else list(np.round(np.linspace(1 / 61, 2 / 61, 18), 5))
for x in levels + [0.0329]:
    far = lambda ids: 100 * np.mean([best[i]["score"] >= x for i in ids]); print(f"{x:.5f}  {far(cal):6.1f} / {far(test):6.1f}  {100 * np.mean([best[i]['score'] < x for i in yes]):6.1f}")
