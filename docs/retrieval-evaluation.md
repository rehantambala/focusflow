# Ask your notes: retrieval evaluation

Measured on 27 December 2026 on an Apple M4 (10 cores, 16 GB), locally. The scripts are in `eval/retrieval/`.

**In short.** No result came from another account. The right document is in the first five for 73.3% of the answerable questions: always, or almost always, when the question uses the words of the notes, and for 33.2% when it does not. No threshold on the fused score separates questions with an answer from those without one, so `RETRIEVAL_MIN_SCORE` stays provisional. In practice it is the model, with the check on quotations, that refuses: it refused 39 of 40 questions without an answer.

## Method

- **Corpus.** `make_corpus.py --docs 10000 --owners 200 --seed 7`: 10,000 invented documents, 50 for each of 200 owners, and 1,500 questions with planted answers: 1,000 answerable, 300 unanswerable, 200 whose answer is only in another owner's notes ("traps").
- **Ingest.** Each document became an upload of a throwaway account in a scratch MongoDB, indexed through the app's own code with the real local embedding model on the CPU.
- **Ranking.** `agents/notes.py` itself, with each asker's own uploads as the allow-list. Results are counted by document, from the first 20 passages.
- **Conflict questions.** The later document is the right one.
- **Split.** The 500 questions without an answer were halved with a fixed seed: 250 to calibrate, 250 to report.

## A. Ingest

| Measure | Value |
|---|---|
| Documents indexed, failed | 10,000, 0 |
| Passages | 29,161 |
| Time | 534.5 s |
| Documents a second | 18.7 |
| Passages a second | 54.6 |
| Index on disk | 80,089,088 bytes in 200 files |
| Vectors in memory, all accounts loaded | 44.8 MB (calculated: 29,161 × 384 × 4 bytes) |
| Agents service after ingest, resident memory | 312,192 kB |

Load average 2.09 at the start and 6.32 at the end. The code search and reading done meanwhile were light, but the machine was not idle.

## B. Ranking

**Leakage count: 0**, over 4,500 searches (1,500 questions, three variants).

Recall in per cent.

| Variant | Kind | recall@1 | recall@5 | recall@10 | MRR | nDCG@10 |
|---|---|---|---|---|---|---|
| BM25 | lexical | 100.0 | 100.0 | 100.0 | 1.000 | 1.000 |
| BM25 | paraphrase | 0.8 | 3.8 | 9.2 | 0.027 | 0.039 |
| BM25 | near-duplicate | 100.0 | 100.0 | 100.0 | 1.000 | 1.000 |
| BM25 | conflict | 44.0 | 100.0 | 100.0 | 0.720 | 0.793 |
| BM25 | **overall** | 54.7 | 61.5 | 63.7 | 0.583 | 0.595 |
| Dense | lexical | 89.5 | 98.5 | 100.0 | 0.932 | 0.949 |
| Dense | paraphrase | 13.5 | 43.8 | 65.5 | 0.277 | 0.355 |
| Dense | near-duplicate | 87.0 | 99.0 | 100.0 | 0.918 | 0.938 |
| Dense | conflict | 53.0 | 98.0 | 100.0 | 0.742 | 0.808 |
| Dense | **overall** | 55.2 | 76.6 | 86.2 | 0.650 | 0.696 |
| Hybrid | lexical | 95.5 | 100.0 | 100.0 | 0.975 | 0.981 |
| Hybrid | paraphrase | 7.8 | 33.2 | 53.8 | 0.203 | 0.268 |
| Hybrid | near-duplicate | 97.0 | 100.0 | 100.0 | 0.980 | 0.985 |
| Hybrid | conflict | 32.0 | 100.0 | 100.0 | 0.653 | 0.744 |
| Hybrid | **overall** | 54.2 | 73.3 | 81.5 | 0.634 | 0.672 |

**The hybrid is not the best variant here.** Dense search alone is ahead by 3.3 points of recall@5. The hybrid gains 1 to 2 points where the words match and loses 10.6 on paraphrases, where BM25 ranks passages that share only common words and fusion gives them equal weight. The overall figure depends on the mix, which is 40% paraphrases by construction; the mix in real use is unknown. The ranking was not changed, since this step allowed no such change. Other weights were measured later (section G). Giving BM25 a vote only when a rare word matches is an untested idea.

The low recall@1 on conflicts is expected: both documents fit the question, and the ranking does not read dates.

## C. Abstention

False-answer rate: the share of questions without an answer whose best score reaches the threshold. Recall loss: the share of answerable questions whose best score does not.

| Threshold | False answers, calibration half | False answers, test half | Recall loss |
|---|---|---|---|
| 0.01639 | 100.0% | 100.0% | 0.0% |
| 0.01736 to 0.02411 (includes the default, 0.02) | 69.6% | 70.4% | 21.8% |
| 0.02507 | 69.6% | 70.0% | 21.9% |
| 0.02604 | 67.2% | 69.2% | 22.5% |
| 0.02700 | 66.8% | 66.8% | 23.5% |
| 0.02797 | 65.6% | 66.4% | 25.9% |
| 0.02893 | 62.0% | 64.0% | 29.0% |
| 0.02989 | 59.2% | 59.6% | 32.0% |
| 0.03086 | 56.0% | 54.0% | 36.2% |
| 0.03182 | 48.0% | 48.4% | 39.2% |
| 2/61, the highest possible | 16.0% | 16.8% | 51.8% |
| Above 2/61: refuses everything | 0.0% | 0.0% | 100.0% |

**No threshold reaches 2% unless it refuses every question.** Fusion uses ranks. A question about an identifier that is not in the notes still has a first result in both searches, because its other words match. The default was therefore not changed and stays marked provisional.

Two other signals, on the same split, each at the lowest threshold with 2% or less on the calibration half:

| Signal | Threshold | Calibration half | Test half | Recall loss | Paraphrases lost |
|---|---|---|---|---|---|
| Fused score | none | | | 100.0% | 100.0% |
| Best cosine | 0.8649 | 2.0% | 2.8% | 71.5% | 100.0% |
| Share of the question's words, weighted by rarity, in the best passage | 0.4815 | 2.0% | 3.6% | 40.0% | 100.0% |

The word share loses no lexical, near-duplicate or conflict question, but refuses every paraphrase and misses 2% on the test half. None of the three can tell an answerable paraphrase from an unanswerable description: their middle values are almost the same (cosine 0.8138 and 0.8140). Neither signal was adopted.

## D. Ablations

Hybrid, whole corpus, one change at a time.

| Characters | Overlap | Passages | recall@5 | Paraphrase recall@5 | MRR | Best score reaches 0.02, no answer exists |
|---|---|---|---|---|---|---|
| **900 (default)** | 0 | 29,161 | 73.3 | 33.2 | 0.634 | 70.0% |
| 600 | 0 | 48,153 | 72.5 | 31.5 | 0.627 | 69.4% |
| 1,200 | 0 | 22,477 | 72.7 | 32.0 | 0.631 | 70.2% |
| 2,400 | 0 | 12,565 | 73.9 | 35.2 | 0.614 | 70.4% |
| 900 | 15% | 31,100 | 72.5 | 31.2 | 0.647 | 69.6% |

At 1,200 and 2,400 characters many passages exceed the embedder's 256 tokens. They were kept whole, so BM25 saw all of the text and the vectors only the beginning. The app itself would halve them. Overlap was tried at 900 characters only.

`top_k` does not change the ranking, only how many passages the model is given. Share of answerable questions with the right document among them:

| Characters | top 5 | top 8 (default) | top 12 |
|---|---|---|---|
| 900 | 72.9 | 77.3 | 81.9 |
| 2,400 | 73.7 | 80.1 | 86.5 |

No variant gains 2 points of recall@5: the best gains 0.6. **No default was changed.**

## E. With the real model

60 questions through `POST /api/ask`, at the default threshold. 48 calls were expected and 56 were made.

| Questions | Correct | Wrong | Abstained |
|---|---|---|---|
| Answerable, 20 | 11 | 2 | 7 |
| &nbsp;&nbsp;lexical, 6 | 6 | 0 | 0 |
| &nbsp;&nbsp;paraphrase, 6 | 0 | 0 | 6 |
| &nbsp;&nbsp;near-duplicate, 4 | 3 | 0 | 1 |
| &nbsp;&nbsp;conflict, 4 | 2 | 2 | 0 |
| Unanswerable, 20 | | 0 | 20 |
| Traps, 20 | | 1 | 19 |

- **Who refused.** Of the 40 questions without an answer, the threshold stopped 7 without a call. The model was asked the other 33 and refused 32.
- **The two wrong conflict answers.** Both values were given, but the earlier was called the accepted one. The script marked all four conflict answers correct, because the right value appears in each; reading them corrected two.
- **The wrong trap answer.** The model answered about a different substance in the asker's own notes (section F, case 5). Nothing came from the other owner.
- **Quotations.** Every citation shown was confirmed in the notes; unconfirmed ones are dropped by design. How many were dropped was not recorded. Case 5 shows the limit: a true quotation can support an answer to another question.
- **Seconds.** Median 1.5 for questions that reached the model; the slowest, 47.1, included retries.

**Deviation.** The run should have stopped at the first 429. The service retries a 429 itself, and the script saw only the final success, so it went on: there were 8 such responses, over 3 questions. The total stayed under the limit of 60. The script now stops at the first question that takes more than one call.

## F. When no answer exists

Scores are of the asker's own documents. In every case, results from other owners: 0.

**1. An identifier that is in no document**
> Which refractive index do my notes give for WF-12967?

149 passages searched. Top three: D004557 0.03252, D004590 0.03178, D004596 0.03175. Decision: the model was asked and found no answer. Shown:
> Your notes do not answer this.

**2. Another identifier that is in no document**
> Which chromosome number do my notes give for BF-19371?

149 passages searched. Top three: D003974 0.03252, D003989 0.03252, D003986 0.0315. Decision: the model was asked and found no answer. Shown:
> Your notes do not answer this.

**3. Trap: the value, 113.0 K, is in another owner's notes**
> State the critical temperature recorded for ZL-96347.

145 passages searched. Top three: D006638 0.03279, D006644 0.03226, D006623 0.03175. Decision: the model was asked and found no answer. Shown:
> Your notes do not answer this.

**4. Trap, described and not named: 171.5 g/L is in another owner's notes**
> How much of the banded fine dust from the boat-building site will dissolve in water?

141 passages searched. Top three: D007153 0.01639, D007171 0.01613, D007159 0.01587. Decision: below the threshold, so no model was asked. Shown:
> Your notes do not answer this.

**5. Trap answered wrongly: 106.8 min is in another owner's notes**
> How long is the wait before the fragile sour corrosive from the train line begins to change?

150 passages searched. Top three: D002657 0.02955, D002669 0.02901, D002678 0.02895. Decision: the model answered from the asker's own notes, about something else. Shown:
> The induction period for Calhurfliis CX-29043 is measured as 24.3 minutes.

with the confirmed quotation "For Calhurfliis CX-29043, the induction period was measured as 24.3 min."

### For contrast: two questions that the notes do answer

**Answered**
> Which refractive index do my notes give for RL-31522?

152 passages searched. Top three: D008629 0.03279, D008632 0.03226, D008601 0.0315. Shown:
> According to your notes, the refractive index for Ulmnavwyrene RL-31522 was measured as 3.001.

**Refused, although the notes hold 55.0 %**
> What share of the theoretical amount is obtained when making the fragile sour corrosive from the river mouth?

147 passages searched. Top three: D005536 0.01639, D005515 0.01613, D005524 0.01587. Decision: below the threshold, so no model was asked. Shown:
> Your notes do not answer this.

## G. Weighted fusion and the refusal signal

A later step, on 27 December 2026, with `eval/retrieval/fusion.py` on the same corpus (seed 7). The index was made again without MongoDB, with the app's own passages (29,161) and embedding model. Each kind of question was halved with a fixed seed: 500 answerable and 250 without an answer to tune on, and as many held out. **Figures are for the held-out half unless marked.** No model was called, and no result came from another owner.

### Weight of BM25, with the vectors at 1

| Weight | Kind | recall@1 | recall@5 | MRR |
|---|---|---|---|---|
| 0 | lexical | 87.5 | 98.0 | 0.918 |
| 0 | paraphrase | 10.0 | 42.5 | 0.253 |
| 0 | near-duplicate | 90.0 | 98.0 | 0.937 |
| 0 | conflict | 52.0 | 98.0 | 0.737 |
| 0 | **overall** | 53.2 | 75.8 | 0.636 |
| 0.25 | lexical | 88.5 | 98.0 | 0.925 |
| 0.25 | paraphrase | 5.5 | 38.0 | 0.211 |
| 0.25 | near-duplicate | 90.0 | 98.0 | 0.938 |
| 0.25 | conflict | 52.0 | 98.0 | 0.741 |
| 0.25 | **overall** | 51.8 | 74.0 | 0.622 |
| 0.5 | lexical | 89.5 | 99.0 | 0.938 |
| 0.5 | paraphrase | 4.5 | 33.5 | 0.188 |
| 0.5 | near-duplicate | 94.0 | 100.0 | 0.964 |
| 0.5 | conflict | 52.0 | 100.0 | 0.754 |
| 0.5 | **overall** | 52.2 | 73.0 | 0.622 |
| 0.75 | lexical | 92.5 | 99.5 | 0.956 |
| 0.75 | paraphrase | 5.5 | 33.0 | 0.192 |
| 0.75 | near-duplicate | 98.0 | 100.0 | 0.985 |
| 0.75 | conflict | 50.0 | 100.0 | 0.747 |
| 0.75 | **overall** | 54.0 | 73.0 | 0.632 |
| 1 | lexical | 94.5 | 100.0 | 0.968 |
| 1 | paraphrase | 5.5 | 32.0 | 0.186 |
| 1 | near-duplicate | 98.0 | 100.0 | 0.985 |
| 1 | conflict | 28.0 | 100.0 | 0.637 |
| 1 | **overall** | 52.6 | 72.8 | 0.624 |

Weight 0 was the best on the tuning half (recall@5 77.4, against 73.8 for equal weights). On the held-out half it gains 3.0 points of recall@5: 27 questions gained and 12 lost, 95% interval 0.6 to 5.4 (paired bootstrap). The gain comes from paraphrases (+10.5). Lexical questions lose 2.0 points of recall@5 and 7.0 of recall@1. Weights 0.25, 0.5 and 0.75 gain 1.2, 0.2 and 0.2, and their intervals include zero.

### Today's threshold at each weight

The fused score can be at most (1 + weight)/61, so 0.02 does not mean the same at another weight. "Delivered": the right document is in the first five and the question is not refused.

| Weight | False answers | Answerable questions refused | Delivered |
|---|---|---|---|
| 0 | 0.0% | 100.0% | 0.0% |
| 0.25 | 51.2% | 37.6% | 59.0% |
| 0.5 | 68.4% | 23.8% | 63.6% |
| 0.75 | 70.0% | 21.6% | 64.4% |
| **1 (default)** | 70.0% | 21.6% | 64.2% |

### Refusal signals

Each at its lowest threshold with at most 2% false answers on the tuning half, at equal weights.

| Signal | Threshold | False answers, tuning | False answers, held-out | Answerable refused | Paraphrases refused | Delivered |
|---|---|---|---|---|---|---|
| Fused score | none | | | 100.0% | 100.0% | 0.0% |
| Best cosine | 0.8651 | 2.0% | 2.4% | 69.4% | 100.0% | 30.6% |
| Word coverage, weighted by rarity | 0.4923 | 2.0% | 2.0% | 40.0% | 100.0% | 60.0% |

The fused score has no such threshold at any of the five weights. Word coverage is the only signal that keeps more than half of the answerable questions: it refuses every paraphrase and no other question. With weight 0 it delivers 58.8%.

### Decision: no default was changed

A default was to change only if held-out recall@5 rose by at least 2 points and false answers did not rise.

- **Weight 0** passes on paper, but only because the present threshold would then refuse every question. A threshold low enough to let questions through would let every question through, since the first result always scores 1/61, and false answers would rise from 70.0% to 100%.
- **Word coverage** does not change the ranking, so recall@5 does not rise. It would cut false answers from 70.0% to 2.0% and refuse 40.0% of the answerable questions instead of 21.6%.
- **Both together** deliver less than either the default or word coverage alone (58.8%, against 64.2% and 60.0%): the ranking gain is in paraphrases, and word coverage refuses all of them.

"False answers" here means that the model would be asked, not that it answered wrongly. In section E the model itself refused 32 of the 33 such questions it was given.

## Limits

- Synthetic text in English, from a small set of sentences. The paraphrase questions are made by synonym swaps: each word of the document is replaced by one fixed synonym, so that under 20% of the content words are shared. They are harder than real wording, since a learner usually keeps some words of the notes. How much harder was not measured, so the paraphrase figures should not be read as a forecast for real questions.
- One embedding model, one machine, one day.
- 56 real calls over 60 questions. With 20 questions in a group, one answer is 5 points.
- The conflict answers and the wrong trap answer were judged by one reading.

## Not evaluated

- A reranker.
- Hindi and Telugu.
- Documents shared between accounts, which the app does not have.
- Real notes, with formulas, tables and reading errors.
- Questions that need two documents, a reason or a summary.
