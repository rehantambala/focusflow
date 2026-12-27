"""Three signals for "the notes do not answer this", on the same split. Offline: nothing here changes production code."""
import json, math, os, random, sys, hashlib, unicodedata
repo, corpus, mapf = sys.argv[1:4]; sys.path.insert(0, f"{repo}/agents")
import numpy as np, notes, tagger
M=json.load(open(mapf)); held=json.load(open(f"{corpus}/owners.json")); Q=[json.loads(l) for l in open(f"{corpus}/questions.jsonl",encoding="utf-8")]; e=tagger.embedder()
key=lambda u: hashlib.sha256(("reader:"+u).encode()).hexdigest()[:32]; ANS=("lexical","paraphrase","near-duplicate","conflict"); S={}
for q in Q:
    a=key(M["owners"][q["asker"]]); v=e([q["text"]])[0]
    r=notes.search(a,q["text"],[M["docs"][d] for d in held[q["asker"]]],vector=v)
    with notes.opened(a) as c:
        rows,x=notes.READY.get(a,c); cos=float((x@v).max()); n=len(rows); W=notes.words_of(q["text"])
        df={w:c.execute("select count(*) from words where words match ?",(f'"{w}"',)).fetchone()[0] for w in W}
    idf={w:math.log(1+n/(1+df[w])) for w in W}; tot=sum(idf.values()) or 1
    cover=max((sum(idf[w] for w in W if w in set(notes.words_of(h["text"])))/tot for h in r["hits"]),default=0)
    S[q["id"]]={"fused":r["hits"][0]["score"],"cosine":cos,"cover":cover}
no=sorted(q["id"] for q in Q if q["kind"] not in ANS); random.Random("calibration 7").shuffle(no); cal,test=no[:250],no[250:]; kind={q["id"]:q for q in Q}; yes=[q["id"] for q in Q if q["kind"] in ANS]
mx=2/61; f=lambda ids,x:100*np.mean([S[i]["fused"]>=x-1e-12 for i in ids]); print(f"fused at its maximum 2/61: false-answer {f(cal,mx):.1f}/{f(test,mx):.1f}, recall loss {100-f(yes,mx):.1f}")
for s in ("fused","cosine","cover"):
    lv=sorted({S[i][s] for i in S}); pick=next((x for x in lv if np.mean([S[i][s]>=x for i in cal])<=.02),None)
    g=lambda ids:100*np.mean([S[i][s]>=pick for i in ids]) if pick is not None else 0.0
    print(f"{s:7} threshold {pick if pick is None else round(pick,4)} calibration {g(cal):.1f} test {g(test):.1f} recall loss {100-g(yes):.1f} | "+" ".join(f"{k} {100-g([i for i in yes if kind[i]['kind']==k]):.1f}" for k in ANS))
isid=lambda i: any(ch.isdigit() for ch in kind[i]["text"]) and "-" in kind[i]["text"] and any(w.isdigit() for w in notes.words_of(kind[i]["text"]))
for nm,ids in (("identifier questions, answerable",[i for i in yes if isid(i)]),("identifier questions, no answer",[i for i in no if isid(i)]),("described, answerable",[i for i in yes if not isid(i)]),("described, no answer",[i for i in no if not isid(i)])):
    print(f"{nm:36}n={len(ids):4} "+" ".join(f"{s} {np.percentile([S[i][s] for i in ids],[5,50,95]).round(4).tolist()}" for s in ("fused","cosine","cover")))
json.dump(S,open(sys.argv[4],"w"))
