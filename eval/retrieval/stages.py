"""Seconds of each stage of a search, in one process, with the functions of agents/notes.py. usage: stages.py <repo> <corpus> <index dir> [queries]"""
import json, os, random, sys, time
repo, corpus, folder = sys.argv[1:4]; N = int(sys.argv[4]) if len(sys.argv) > 4 else 500
os.environ["HF_HUB_OFFLINE"] = "1"; os.environ["NOTES_INDEX_DIR"] = folder; sys.path.insert(0, f"{repo}/agents")
import hashlib, numpy as np, notes, tagger
M = json.load(open(f"{folder}/map.json")); held = json.load(open(f"{corpus}/owners.json")); Q = [json.loads(l) for l in open(f"{corpus}/questions.jsonl", encoding="utf-8")]
Q = [q for q in Q if held[q["asker"]]]; random.Random(5).shuffle(Q); Q = (Q * (N // len(Q) + 1))[:N]; key = lambda o: hashlib.sha256(("reader:" + M["owners"][o]).encode()).hexdigest()[:32]
e = tagger.embedder(); e(["warm"]); t = {k: [] for k in ("embedding", "BM25", "dense", "fusion", "allowed documents in the file", "whole search")}; clock = time.perf_counter
for o in {q["asker"] for q in Q}:       # vectors ready, as after an account's first question
    with notes.opened(key(o)) as c: notes.READY.get(key(o), c)
for q in Q:
    a = key(q["asker"]); allowed = [M["docs"][d] for d in held[q["asker"]]]
    s = clock(); v = e([q["text"]])[0]; t["embedding"].append(clock() - s)
    with notes.opened(a) as c:
        s = clock(); ids = {}; wanted = sorted(set(allowed))
        for i in range(0, len(wanted), 500): part = wanted[i: i + 500]; ids.update((n, d) for n, d in c.execute(f"select num, id from docs where id in ({','.join('?' * len(part))})", part))
        nums = sorted(ids); t["allowed documents in the file"].append(clock() - s); rows, x = notes.READY.get(a, c)
        s = clock(); w = notes.by_words(c, q["text"], nums); t["BM25"].append(clock() - s)
        s = clock(); m = notes.by_meaning(rows, x, v, nums); t["dense"].append(clock() - s)
        s = clock(); notes.fuse(w, m); t["fusion"].append(clock() - s)
    s = clock(); notes.search(a, q["text"], allowed, vector=v); t["whole search"].append(clock() - s)
print(json.dumps({k: [round(float(p) * 1000, 2) for p in np.percentile(v, [50, 95, 99])] for k, v in t.items()}), "ms p50 p95 p99, n", len(Q))
