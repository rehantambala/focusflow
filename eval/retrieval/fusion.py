"""Weights for the two searches, and signals for refusing, tuned on one half of the questions and reported on the other. No model call, no MongoDB.
usage: fusion.py <repo> <corpus> <workdir> [workers]      the index is made in <workdir>/fusion-index once, and used again if it is there"""
import collections, hashlib, json, math, os, random, sys
from multiprocessing import Pool
repo, corpus, work = sys.argv[1:4]; workers = int(sys.argv[4]) if len(sys.argv) > 4 else 6
os.environ["HF_HUB_OFFLINE"] = "1"; os.environ["NOTES_INDEX_DIR"] = f"{work}/fusion-index"; sys.path.insert(0, f"{repo}/agents")
import numpy as np, onnxruntime as ort
real = ort.SessionOptions
def one():
    o = real(); o.intra_op_num_threads = 1; o.inter_op_num_threads = 1; return o
ort.SessionOptions = one
import notes, tagger
ANSWERABLE = ("lexical", "paraphrase", "near-duplicate", "conflict"); NONE = ("unanswerable", "cross-owner-trap")
WEIGHTS = (0, 0.25, 0.5, 0.75, 1); FLOOR = 0.02; MOST_FALSE = 0.02     # FLOOR: the default of RETRIEVAL_MIN_SCORE
key = lambda o: hashlib.sha256(o.encode()).hexdigest()[:32]

def index(job):
    o, docs = job; e = tagger.embedder(); n = 0
    for d in docs:
        rows = notes.passages([{"n": 1, "text": open(f"{corpus}/documents/{d}.txt", encoding="utf-8").read()}], 900, 0)
        for r in rows: r["vector"] = notes.pack(e([r["text"]], "passage: ")[0])
        n += notes.put(key(o), d, rows)
    return n

def weighted(words, meaning, w):
    """Reciprocal rank fusion with BM25 counted w times and the vectors once. w = 1 is what notes.fuse does."""
    score = {}
    for part, found in ((w, words), (1, meaning)):
        for rank, row in enumerate(found, 1):
            if part: score[row] = score.get(row, 0.0) + part / (notes.RRF + rank)
    return sorted(score.items(), key=lambda x: (-x[1], x[0]))

def halves(ids, seed):
    ids = sorted(ids); random.Random(seed).shuffle(ids); return ids[: len(ids) // 2], ids[len(ids) // 2:]

def main():
    held = json.load(open(f"{corpus}/owners.json")); Q = [json.loads(x) for x in open(f"{corpus}/questions.jsonl", encoding="utf-8")]
    if not os.path.isdir(os.environ["NOTES_INDEX_DIR"]):
        with Pool(workers) as p: print("passages", sum(p.imap_unordered(index, held.items(), 4)))
    e = tagger.embedder(); got = {}; leaks = 0
    for q in Q:
        a, v = key(q["asker"]), np.asarray(e([q["text"]])[0], np.float32)
        with notes.opened(a) as c:
            ids = dict(c.execute("select num, id from docs")); nums = sorted(ids); rows, x = notes.READY.get(a, c); asked = notes.words_of(q["text"])
            words, meaning = notes.by_words(c, q["text"], nums), notes.by_meaning(rows, x, v, nums)
            assert weighted(words, meaning, 1) == notes.fuse(words, meaning)
            df = {w: c.execute("select count(*) from words where words match ?", (f'"{w}"',)).fetchone()[0] for w in asked}
            idf = {w: math.log(1 + len(rows) / (1 + df[w])) for w in asked}; total = sum(idf.values()) or 1; g = {"cosine": float((x @ v).max())}
            for w in WEIGHTS:
                found = weighted(words, meaning, w)[:20]; docs = list(dict.fromkeys(ids[r >> notes.SHIFT] for r, _ in found)); leaks += sum(d not in held[q["asker"]] for d in docs)
                texts = [set(notes.words_of(c.execute("select text from words where rowid = ?", (r,)).fetchone()[0])) for r, _ in found[: notes.TOP]]
                gold = q["gold_documents"][0] if q["kind"] in ANSWERABLE else None
                g[w] = {"rank": docs.index(gold) + 1 if gold in docs else None, "fused": found[0][1] if found else 0.0,
                        "cover": max((sum(idf[t] for t in asked if t in text) / total for text in texts), default=0.0)}
        got[q["id"]] = g
    by = collections.defaultdict(list)
    for q in Q: by[q["kind"]].append(q["id"])
    tune, test = {}, {}
    for k in (*ANSWERABLE, *NONE): tune[k], test[k] = halves(by[k], f"fusion 7 {k}")       # each kind is halved, so both halves have the same mix
    every = lambda half, kinds: [i for k in kinds for i in half[k]]
    print("questions, tuning and held-out:", {k: (len(tune[k]), len(test[k])) for k in tune}, "| results from another owner:", leaks)
    hit = lambda ids, w, n: 100 * np.mean([bool(got[i][w]["rank"] and got[i][w]["rank"] <= n) for i in ids]); mrr = lambda ids, w: np.mean([1 / got[i][w]["rank"] if got[i][w]["rank"] else 0 for i in ids])
    for name, half in (("TUNING", tune), ("HELD-OUT", test)):
        print(f"\n{name}  weight kind recall@1 recall@5 MRR")
        for w in WEIGHTS:
            for k in (*ANSWERABLE, "overall"):
                ids = half[k] if k in half else every(half, ANSWERABLE); print(f"{w:<5} {k:15} {hit(ids, w, 1):6.1f} {hit(ids, w, 5):6.1f} {mrr(ids, w):.3f}")
    best = max(WEIGHTS, key=lambda w: (hit(every(tune, ANSWERABLE), w, 5), mrr(every(tune, ANSWERABLE), w))); print("\nbest weight on the tuning half:", best)
    print(f"\nthe threshold of today, {FLOOR}, at each weight, held-out: false answers | answerable refused | right document in the first five and not refused")
    for w in WEIGHTS:
        over = lambda i: got[i][w]["fused"] >= FLOOR - 1e-12; yes = every(test, ANSWERABLE)
        print(f"{w:<5} {100 * np.mean([over(i) for i in every(test, NONE)]):6.1f} {100 * np.mean([not over(i) for i in yes]):6.1f} {100 * np.mean([over(i) and bool(got[i][w]['rank'] and got[i][w]['rank'] <= 5) for i in yes]):6.1f}")
    print(f"\nrefusal signals: lowest threshold with at most {MOST_FALSE:.0%} false answers on the tuning half | false answers tuning, held-out | answerable refused, held-out, and by kind | right document in the first five and not refused")
    for w in WEIGHTS:
        for s in ("fused", "cosine", "cover"):
            if s == "cosine" and w != 1: continue       # the weights do not change it
            val = (lambda i: got[i]["cosine"]) if s == "cosine" else (lambda i: got[i][w][s])
            pick = next((x for x in sorted({val(i) for i in got}) if np.mean([val(i) >= x for i in every(tune, NONE)]) <= MOST_FALSE), None)
            far = lambda ids: 100 * np.mean([pick is not None and val(i) >= pick for i in ids])
            print(f"weight {w:<5}{s:7} {'none' if pick is None else format(pick, '.5f')} | {far(every(tune, NONE)):.1f} {far(every(test, NONE)):.1f} | {100 - far(every(test, ANSWERABLE)):.1f} | " + " ".join(f"{k} {100 - far(test[k]):.1f}" for k in ANSWERABLE)
                  + f" | {100 * np.mean([pick is not None and val(i) >= pick and bool(got[i][w]['rank'] and got[i][w]['rank'] <= 5) for i in every(test, ANSWERABLE)]):.1f}")
    five = lambda i, w: bool(got[i][w]["rank"] and got[i][w]["rank"] <= 5); yes = every(test, ANSWERABLE); now = np.array([five(i, 1) for i in yes], int); rng = np.random.default_rng(7)
    print("\nrecall@5 against equal weights, held-out: questions gained, lost | difference in points, 95% interval (paired bootstrap, 10,000 draws)")
    for w in WEIGHTS[:-1]:
        d = np.array([five(i, w) for i in yes], int) - now; draws = 100 * d[rng.integers(0, len(d), (10000, len(d)))].mean(1)
        print(f"{w:<5} {(d > 0).sum()} {(d < 0).sum()} | {100 * d.mean():+.1f} {np.percentile(draws, 2.5):+.1f} to {np.percentile(draws, 97.5):+.1f}")
    json.dump(got, open(f"{work}/fusion.json", "w"))

if __name__ == "__main__": main()
