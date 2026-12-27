"""Chunk size and overlap, hybrid only, on the whole corpus. Vectors are made in several one-thread processes, which is faster than one process with many threads.
usage: ablate.py <repo> <corpus> <workdir> <size> <overlap> [workers]"""
import json, math, os, random, sys, time, hashlib, collections, shutil
from multiprocessing import Pool
repo, corpus, work, size, overlap = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), float(sys.argv[5]); workers = int(sys.argv[6]) if len(sys.argv) > 6 else 6
os.environ["HF_HUB_OFFLINE"] = "1"; os.environ["NOTES_INDEX_DIR"] = f"{work}/ab-{size}-{overlap}"; sys.path.insert(0, f"{repo}/agents")
import numpy as np, onnxruntime as ort
real = ort.SessionOptions
def one():
    o = real(); o.intra_op_num_threads = 1; o.inter_op_num_threads = 1; return o
ort.SessionOptions = one
import notes, tagger
key = lambda o: hashlib.sha256(o.encode()).hexdigest()[:32]
def owner(job):
    o, docs = job; e = tagger.embedder(); n = 0
    for d in docs:
        rows = notes.passages([{"n": 1, "text": open(f"{corpus}/documents/{d}.txt", encoding="utf-8").read()}], size, overlap)
        if CUT: rows = [{"page": 1, "text": t} for t in notes.pieces(open(f"{corpus}/documents/{d}.txt", encoding="utf-8").read(), size, overlap)]
        for r in rows: r["vector"] = notes.pack(e([r["text"]], "passage: ")[0])
        n += notes.put(key(o), d, rows)
    return n
CUT = os.getenv("CUT") == "1"    # keep passages beyond 256 tokens whole: words see all of the text, vectors only its beginning
if __name__ == "__main__":
    shutil.rmtree(os.environ["NOTES_INDEX_DIR"], ignore_errors=True); held = json.load(open(f"{corpus}/owners.json")); Q = [json.loads(l) for l in open(f"{corpus}/questions.jsonl", encoding="utf-8")]; t = time.time()
    with Pool(workers) as p: n = sum(p.imap_unordered(owner, held.items(), 4))
    took = time.time() - t; e = tagger.embedder(); ANS = ("lexical", "paraphrase", "near-duplicate", "conflict"); rows, best = collections.defaultdict(list), {}
    for q in Q:
        hits = notes.search(key(q["asker"]), q["text"], held[q["asker"]], vector=e([q["text"]])[0], top=20)["hits"]; best[q["id"]] = hits[0]["score"] if hits else 0
        if q["kind"] in ANS:
            g = q["gold_documents"][0]; docs = list(dict.fromkeys(h["deck"] for h in hits)); r = docs.index(g) + 1 if g in docs else None
            top = [any(h["deck"] == g for h in hits[:k]) for k in (5, 8, 12)]
            rows[q["kind"]].append([bool(r and r <= 5), 1 / r if r else 0, *top])
    rows["overall"] = [x for k in ANS for x in rows[k]]; no = [q["id"] for q in Q if q["kind"] not in ANS]; yes = [q["id"] for q in Q if q["kind"] in ANS]
    print(json.dumps({"size": size, "overlap": overlap, "whole": CUT, "passages": n, "seconds": round(took), "recall5_mrr_top5_top8_top12": {k: [round(float(v) * 100, 1) for v in np.mean(np.array(x, float), 0)] for k, x in rows.items()},
        "false_answer_at_default": round(100 * float(np.mean([best[i] >= 0.02 for i in no])), 1), "mean_best_no_yes": [round(float(np.mean([best[i] for i in s])), 5) for s in (no, yes)]}))
    shutil.rmtree(os.environ["NOTES_INDEX_DIR"], ignore_errors=True)
