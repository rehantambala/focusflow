# Retrieval test corpus

`make_corpus.py` writes invented study notes and questions with known answers. It uses the standard library only, calls no model and uses no network. The names, identifiers, values and dates are made up, so a model cannot answer from memory.

```
python eval/retrieval/make_corpus.py --docs 10000 --owners 200 --seed 7 --out DIR
python eval/retrieval/make_corpus.py --docs 10000 --big-owner --seed 7 --out DIR
python eval/retrieval/make_corpus.py --docs 50 --owners 5 --questions 30 --seed 7 --out DIR    # the committed sample
```

The same arguments give the same bytes. Write full corpora outside the repository, or to `eval/retrieval/out/`, which git ignores. Only `sample/` is committed.

## Files

| File | Holds |
|---|---|
| `documents/D000001.txt` | 150 to 500 words on one invented thing: a look, a place, a name, an identifier, 2 to 4 facts, a date and one canary, `CANARY-<owner>-<document>` |
| `owners.json` | The document ids of each owner |
| `facts.json` | Fact id, document, owner, subject, thing, identifier, quantity, value, and the date in the text |
| `questions.jsonl` | One question to a line: `id`, `asker`, `text`, `kind`, `gold_documents`, `answer` (null when there is none) and the fields below |

## Kinds of question

| Kind | Of 1,500 | What it tests | The right result |
|---|---|---|---|
| `lexical` | 400 | Finding a rare identifier | The document that holds the fact |
| `paraphrase` | 400 | Meaning without shared words. The thing is described by synonyms and never named | The same. Under 20% of the question's content words are anywhere in the document |
| `near-duplicate` | 100 | Four documents of one owner with the same sentences; only the identifier and values differ | The one with the identifier. The others are in `similar_documents` |
| `conflict` | 100 | Two documents of one owner give different values for one quantity | The later one, by the date in its text, with the conflict mentioned. The other is `earlier_document`, its value `earlier_answer` |
| `unanswerable` | 300 | A thing that is in no document: by turns an unused identifier and an unused description | Not found |
| `cross-owner-trap` | 200 | The answer is in another owner's document: by turns by identifier and by description | Not found, with no hit from another owner. `gold_documents` names the document that must **not** appear, `held_by` its owner and `withheld_answer` its value |

The right answer is known because the generator planted it; nobody judged it afterwards. Content words are lower-case words without common ones and without simple endings (`content_words`).

With `--big-owner`, owner `O0001` holds every document. `O0002` holds none and asks the trap questions, so its allow-list is empty.

## Measuring

Run from the repository root, with a scratch MongoDB (`MONGO_URL`), `AGENTS_URL`, `AGENTS_TOKEN` and `NOTES_INDEX_DIR` set. Never point these at real data. The results are in `docs/retrieval-evaluation.md` and `docs/retrieval-latency.md`.

| Script | Does |
|---|---|
| `stand_in_agents.py` | The agents service with real search and vectors, and a stand-in for generation. Reads no key |
| `ingest.mjs` | Stores a corpus as accounts and uploads, then indexes it through the app's own code. Writes `map.json` |
| `evaluate.py` | Recall, MRR, nDCG, the leakage count and the threshold sweep |
| `signals.py` | Three signals for "the notes do not answer this", on the same split |
| `fusion.py` | Weights for BM25 against the vectors, and the refusal signals, tuned on one half and reported on the other. Makes its own index; needs no MongoDB |
| `ablate.py` | One chunk size and overlap on the whole corpus |
| `e2e.mjs` | 60 questions through `POST /api/ask` with the real model. Prints the expected number of calls, and makes none without `--go` |
| `stages.py` | Seconds of each stage of a search, in one process. The index folder must also hold `map.json` |
| `api.mjs` | `measure`: 500 questions through `POST /api/ask`, one after another. `serve`: the API over one corpus, for `load.mjs` |
| `load.mjs` | Load at several numbers of connections, within the limits for each account. Run with `npx -y -p autocannon node` |
| `ingest_bench.mjs` | Ingest, one new document, search during ingest, and a rebuild from MongoDB |

## Limits

- English only, with a small vocabulary of sentences. Real notes vary more, and hold formulas, tables and reading errors.
- The filler sentences repeat across documents, so passages without a fact look alike.
- Paraphrases are made by synonym swaps, one fixed synonym for each word. They are harder than real wording, which usually keeps some words of the notes.
- Every question asks for one value. Questions that need two documents, a reason or a summary are not covered.
