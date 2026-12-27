# Ask your notes: report

Assembled on 27 December 2026 from three files. Every number was copied from the one named beside it:

- **Design**: `docs/RETRIEVAL-DESIGN.md`
- **Evaluation**: `docs/retrieval-evaluation.md`
- **Latency**: `docs/retrieval-latency.md`

## 1. What was built

A learner asks a question, and the app answers only from that learner's own uploads, with quotations. When it finds no answer in them, it says so and says how much was searched.

1. An upload that is ready is cut into passages, and each gets a vector from a model on the server's own machine. MongoDB keeps both.
2. The agents service holds a search index for each account, as one file.
3. For a question, the API reads the account's uploads from the database. Only those are searched, by words (BM25) and by meaning (vectors), and the two results are merged.
4. If the best score is too low, the answer is "Your notes do not answer this." and no language model is asked.
5. Otherwise the language model receives the question and the passages found, and nothing else. Quotations that are not in those passages are dropped. If none is left, the answer is again that the notes do not answer.

## 2. Technical decisions

| Decision | Why | Number | Source |
|---|---|---|---|
| Store: SQLite FTS5 and numpy, in the service that already existed | No new dependency or service. An exact search loses nothing to approximation | At 50,000 passages: dense p50 1.38 ms, BM25 p50 4.82 ms | Design, B1 and B3 |
| One index file for each account | In a shared table, the BM25 score of one unchanged row moved after three other rows were added, so accounts would affect each other's order | -0.956 to -0.00000086 | Design, B3 |
| Vectors kept in MongoDB | An index file may be lost, and making vectors again is slow | 10,000 documents rebuilt in 21.6 s | Latency, C |
| Two searches, merged by rank | Words find exact identifiers; vectors find other wording. **The measurement supports this only in part**: see the next section | recall@5: BM25 61.5, dense 76.6, hybrid 73.3 | Evaluation, B |
| Allow-list applied before ranking | Another account's text cannot take a place in the results or change the order | 0 leaks in 4,500 searches | Evaluation, B |
| Abstention threshold left at 0.02 and marked provisional | No threshold separates the two kinds of question | At 0.02: 70.4% of questions without an answer still pass, and 21.8% of answerable ones are refused | Evaluation, C |
| Passages of at most 900 characters, no overlap | Fits the sentence model's 256 tokens. No other setting gained 2 points | recall@5 73.3; the best alternative 73.9 | Evaluation, D |
| 8 passages given to the model | Kept as it was: only the share of right documents reaching the model was measured, not the effect on answers | Right document among 5, 8, 12: 72.9%, 77.3%, 81.9% | Evaluation, D |

### Two findings against the design

- **The hybrid is not the best ranking on this test.** Dense search alone is 3.3 points of recall@5 ahead overall, and 10.6 points ahead on paraphrases (43.8 against 33.2). The hybrid is ahead by 1 to 2 points where the question uses the words of the notes. (Evaluation, B)
- **The threshold does little of the refusing.** Of 40 questions without an answer, it stopped 7; the language model refused 32 of the other 33. Below the threshold no model call is spent, but answerable paraphrases are lost there too. (Evaluation, E)

## 3. Trade-offs accepted

| Trade-off | Consequence | Source |
|---|---|---|
| No approximate index | Search time grows with the size of one account. The design would change at about 500,000 passages in one account | Design, C |
| No reranker | The right document is outside the first five for 26.7% of answerable questions (100 less 73.3) | Evaluation, B |
| A second store beside MongoDB | It must be kept consistent. It can be rebuilt, and deletions that fail are written down and tried again | Design, C and D |
| One agents process owns the index files | More processes would need accounts to be divided between them | Design, C |
| Evaluated in English only, on invented text | Nothing is known about quality in Hindi or Telugu, or on real notes | Evaluation, Limits |
| Quotations prove that words are in the notes, not that they answer the question | One of 20 trap questions got a true quotation about another substance | Evaluation, E and F |

## 4. Improvements measured

| Change | Before | After | Commit |
|---|---|---|---|
| Certificates read once for all model clients | 131 to 139 requests a second at 16 connections; p95 147 to 175 ms | 235 to 252 (the spread between runs); p95 81 to 89 ms | `e8d0832` |
| Sentence model limited to four threads | 92 requests a second at one connection; p95 13.0 ms | 132; p95 9.5 ms | `b811aef` |
| Both: `POST /api/ask`, 10,000 documents, stand-in generation | p50 16.89, p95 20.29, p99 21.11 ms | p50 8.23, p95 10.63, p99 12.09 ms | both |

Source: Latency, A and D. Neither changed the ranking: recall@5 is 73.3 before and after. **Accuracy was measured and not improved**: no setting met the bar for a change.

### Weights and refusal signals

A later step tried other weights for BM25 (vectors at 1) and other signals for refusing. Figures are for the held-out half: 500 answerable questions and 250 without an answer. No model was called, and "false answers" means that the model would be asked. Source: Evaluation, G.

| Weight of BM25 | recall@5 | Paraphrase recall@5 | False answers at 0.02 | Answerable refused at 0.02 | Delivered |
|---|---|---|---|---|---|
| 0 | 75.8 | 42.5 | 0.0% | 100.0% | 0.0% |
| 0.25 | 74.0 | 38.0 | 51.2% | 37.6% | 59.0% |
| 0.5 | 73.0 | 33.5 | 68.4% | 23.8% | 63.6% |
| 0.75 | 73.0 | 33.0 | 70.0% | 21.6% | 64.4% |
| **1 (default)** | 72.8 | 32.0 | 70.0% | 21.6% | 64.2% |

"Delivered": the right document is in the first five and the question is not refused.

| Refusal signal, equal weights | False answers | Answerable refused | Paraphrases refused | Delivered |
|---|---|---|---|---|
| Fused score, no usable threshold | | 100.0% | 100.0% | 0.0% |
| Best cosine, 0.8651 | 2.4% | 69.4% | 100.0% | 30.6% |
| Word coverage, 0.4923 | 2.0% | 40.0% | 100.0% | 60.0% |

**No default was changed.** The rule was that held-out recall@5 must rise by at least 2 points and false answers must not rise.

- **Weight 0** gains 3.0 points (95% interval 0.6 to 5.4), but the present threshold would then refuse every question. A threshold low enough to let questions through would let all through, and false answers would rise from 70.0% to 100%.
- **Weights 0.25, 0.5 and 0.75** gain 1.2, 0.2 and 0.2 points, and their intervals include zero.
- **Word coverage** does not change the ranking, so recall@5 does not rise. It would refuse 40.0% of answerable questions instead of 21.6%, and every paraphrase.
- **Weight 0 with word coverage** delivers 58.8%, less than the default (64.2%) or word coverage alone (60.0%).

## 5. When no answer exists

Five cases, each with 0 results from other owners. Source: Evaluation, F, which also has the scores.

| Question | Truth | Decision | Shown |
|---|---|---|---|
| Which refractive index do my notes give for WF-12967? | In no document | The model was asked and refused | Your notes do not answer this. |
| Which chromosome number do my notes give for BF-19371? | In no document | The model was asked and refused | Your notes do not answer this. |
| State the critical temperature recorded for ZL-96347. | In another owner's notes | The model was asked and refused | Your notes do not answer this. |
| How much of the banded fine dust from the boat-building site will dissolve in water? | In another owner's notes | Below the threshold; no model asked | Your notes do not answer this. |
| How long is the wait before the fragile sour corrosive from the train line begins to change? | In another owner's notes | **Answered wrongly**, from the asker's own notes about something else | The induction period for Calhurfliis CX-29043 is measured as 24.3 minutes. |

With the real model, over 60 questions (Evaluation, E):

| Questions | Correct | Wrong | Abstained |
|---|---|---|---|
| Answerable, 20 | 11 | 2 | 7 |
| Unanswerable, 20 | | 0 | 20 |
| Traps, 20 | | 1 | 19 |

All six paraphrases among the 20 were refused although the notes hold the answer.

## 6. Access control

**The model.** The API makes the list of allowed uploads afresh from the database for every question. The browser can narrow the list and not widen it; an id that is not the account's gets the same 404 as one that does not exist. The search takes the list as a required argument, and an empty list finds nothing. The language model cannot search. (Design, D)

**The tests.** `server/tests/ask.test.mjs` and `agents/tests/test_notes.py` cover another account's planted canary, foreign ids, an injected instruction in a document, deletion, an empty list, and the logs. They run in `npm run verify`.

**The result.** The canary tests pass. On the 10,000-document corpus, the leakage count was 0 over 4,500 searches, and 0 again after the changes for speed. (Evaluation, B; Latency, D)

**Not ruled out.** The accounts share one process, so heavy use by one can slow another. A test can bound this and cannot exclude it. (Design, D)

## 7. Latency and throughput

One question at a time, after the changes, in milliseconds, p50 / p95 / p99 (Latency, A2):

| Stage | 10,000 documents, 200 accounts | 10,000 in one account |
|---|---|---|
| Allow-list from MongoDB | 0.27 / 0.52 / 0.64 | 10.66 / 12.94 / 16.82 |
| Embedding the question | 2.04 / 2.88 / 3.07 | 2.19 / 3.10 / 3.86 |
| Allowed documents, in the index file | 0.34 / 0.42 / 1.72 | 7.84 / 8.90 / 11.99 |
| BM25 | 0.25 / 1.11 / 1.34 | 3.16 / 12.16 / 12.98 |
| Dense search | 0.05 / 0.07 / 0.08 | 1.17 / 1.44 / 1.74 |
| Fusion | 0.01 / 0.02 / 0.03 | 0.03 / 0.04 / 0.07 |
| Total, stand-in generation | 8.23 / 10.63 / 12.09 | 39.24 / 47.83 / 52.22 |

The real model adds a median of 1.4 s; the slowest of 10 calls took 8.61 s. (Latency, A3)

Load, after both changes, with stand-in generation (Latency, B). Each row is one run of 15 seconds. The 252.3 at 16 connections is the top of the 235 to 252 between runs given in section 4 (Latency, D):

| Connections | Requests a second | p95, ms | Errors |
|---|---|---|---|
| 1 | 132.1 | 9.5 | 0 |
| 4 | 265.2 | 19.4 | 0 |
| 16 | 252.3 | 83.3 | 0 |
| 32 | 237.8 | 166.6 | 0 |

The limit is the one thread that embeds questions. Ingest runs at 23.7 documents a second, and a search during a bulk ingest has a p95 of 18.4 ms. (Latency, B and C)

## 8. What was not done

- A reranker.
- A better signal for abstention. Two others were tried, and both refused every paraphrase (section 4, Weights and refusal signals).
- Evaluation in Hindi and Telugu, on real notes, or on questions that need two documents or a reason.
- A deployment host, Linux, or fewer cores; load with the real model.
- An upload of a real file after the change to the model client: not tested live.
