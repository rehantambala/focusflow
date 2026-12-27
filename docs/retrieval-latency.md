# Ask your notes: latency, throughput and ingest

Measured on 27 December 2026. Everything ran on one machine, on 127.0.0.1. Generation was a stand-in that takes no model time, except in section A3. Scripts: `eval/retrieval/`.

**In short.** With 10,000 documents in 200 accounts, the app's own work for one question takes 8.2 ms at the median (16.9 before the changes below). The model's answer takes about 1.4 seconds. The bottleneck was not the search: the model's SDK read the TLS certificates three times for every call.

## The machine

Apple M4, 10 cores, 16 GB, macOS, running on battery. Other programs were open (a browser and this session). Each run started at a load average below 4, given beside it; it was never idle. Where a run began above 4 or the machine slept during it, the result was discarded and the run repeated.

## A. One question at a time

500 questions in each run (504 for the single account). Vectors were already in memory. Milliseconds: p50 / p95 / p99. Load is the one-minute average at the start.

### A1. Before the changes

| Stage | 1,000 documents | 5,000 | 10,000 | 10,000 in one account |
|---|---|---|---|---|
| Allow-list from MongoDB | 0.24 / 0.49 / 0.57 | 0.24 / 0.50 / 0.60 | 0.29 / 0.67 / 0.86 | 10.76 / 13.41 / 17.38 |
| Embedding the question | 2.11 / 3.24 / 3.85 | 2.06 / 2.89 / 3.51 | 2.20 / 3.40 / 4.11 | 2.26 / 3.06 / 4.40 |
| Allowed documents, in the index file | 0.30 / 0.44 / 0.52 | 0.31 / 0.42 / 0.47 | 0.35 / 0.50 / 0.62 | 7.71 / 10.26 / 12.53 |
| BM25 | 0.13 / 0.26 / 0.30 | 0.18 / 0.37 / 0.42 | 0.17 / 0.36 / 0.45 | 3.11 / 12.14 / 12.87 |
| Dense search | 0.03 / 0.05 / 0.12 | 0.04 / 0.05 / 0.07 | 0.05 / 0.09 / 0.16 | 1.15 / 1.35 / 1.75 |
| Fusion | 0.00 / 0.01 / 0.01 | 0.01 / 0.02 / 0.02 | 0.01 / 0.02 / 0.04 | 0.03 / 0.04 / 0.05 |
| **Total, `POST /api/ask`** | 16.21 / 19.77 / 21.30 | 16.51 / 19.93 / 21.07 | **16.89 / 20.29 / 21.11** | 46.59 / 53.88 / 62.82 |
| Load, stages and total | 3.88, 3.72 | 3.86, 3.71 | 3.96, 3.80 | 3.84, 3.56 |

### A2. After the changes

| Stage | 1,000 documents | 5,000 | 10,000 | 10,000 in one account |
|---|---|---|---|---|
| Allow-list from MongoDB | 0.26 / 0.45 / 0.65 | 0.23 / 0.44 / 0.64 | 0.27 / 0.52 / 0.64 | 10.66 / 12.94 / 16.82 |
| Embedding the question | 1.91 / 2.71 / 2.96 | 1.99 / 2.74 / 3.02 | 2.04 / 2.88 / 3.07 | 2.19 / 3.10 / 3.86 |
| Allowed documents, in the index file | 0.30 / 0.37 / 0.40 | 0.32 / 0.39 / 0.42 | 0.34 / 0.42 / 1.72 | 7.84 / 8.90 / 11.99 |
| BM25 | 0.14 / 0.46 / 0.62 | 0.22 / 0.61 / 0.74 | 0.25 / 1.11 / 1.34 | 3.16 / 12.16 / 12.98 |
| Dense search | 0.03 / 0.05 / 0.06 | 0.04 / 0.06 / 0.07 | 0.05 / 0.07 / 0.08 | 1.17 / 1.44 / 1.74 |
| Fusion | 0.00 / 0.01 / 0.01 | 0.01 / 0.02 / 0.02 | 0.01 / 0.02 / 0.03 | 0.03 / 0.04 / 0.07 |
| **Total, `POST /api/ask`** | 7.58 / 9.98 / 12.34 | 8.05 / 10.18 / 13.40 | **8.23 / 10.63 / 12.09** | 39.24 / 47.83 / 52.22 |
| Load, stages and total | 3.00, 2.92 | 3.09, 3.08 | 3.32, 3.61 | 3.88, 3.78 |

- **The stages do not add up to the total.** They were timed in one process. The total adds two HTTP calls between the services, about ten small database commands for the sign-in, the allowance and the record of the call, and the checks on quotations.
- **Slowest search stage:** embedding the question. In an account with 10,000 uploads it is reading the allow-list from MongoDB, then finding those uploads in the index file.
- **Size of the whole collection.** It hardly matters, because each account has its own index. What matters is the size of the asker's own account.
- **The single account** cannot arise today: the app allows 40 uploads for each account (`docs/RETRIEVAL-DESIGN.md`, A). It shows how the search grows. Its questions were sent in 18 groups of 28, each to a freshly started API, because the app allows 30 questions a minute for each account.

### A3. Generation with the real model

10 answerable questions, 10 calls to `/answer`: p50 1.4 s, maximum 8.61 s. All 10 gave the right value. The slowest three took 3.64, 5.21 and 8.61 s. The service's log shows two answers of 429, 503 or 504, which it retries itself; which questions they belonged to was not recorded. Generation is more than 99% of the time a learner waits at the median.

## B. Throughput

`POST /api/ask` over 200 signed-in accounts, 10,000 documents, stand-in generation. p95 is of the answered requests, in milliseconds. Memory (RSS) is in MB, before and after the run. Cores: processor time used over the length of the run.

**Before the changes, 30 seconds each**

| Connections | Requests a second | p50 | p95 | Errors | Cores, API / agents | API memory | Agents memory | Load |
|---|---|---|---|---|---|---|---|---|
| 1 | 61.1 | 17 | 21.6 | 0 | 0.26 / 3.30 | 179 to 329 | 819 to 820 | 2.70 |
| 4 | 110.3 | 36 | 48.2 | 0 | 0.48 / 4.80 | 175 to 381 | 820 to 786 | 2.71 |
| 16 | 130.5 | 119 | 175.4 | 0 | 0.47 / 4.52 | 381 to 406 | 786 to 401 | 3.69 |
| 32 | 142.5 | 226 | 288.2 | 0 | 0.44 / 4.71 | 407 to 426 | 401 to 404 | 3.81 |

**After both changes, 15 seconds each**

| Connections | Requests a second | p50 | p95 | Errors | Cores, API / agents | API memory | Agents memory | Load |
|---|---|---|---|---|---|---|---|---|
| 1 | 132.1 | 7 | 9.5 | 0 | 0.30 / 3.54 | 352 to 353 | 221 to 818 | 3.37 |
| 4 | 265.2 | 14 | 19.4 | 0 | 0.81 / 4.62 | 353 to 353 | 818 to 820 | 3.66 |
| 16 | 252.3 | 61 | 83.3 | 0 | 0.85 / 5.38 | 353 to 353 | 820 to 824 | 3.69 |
| 32 | 237.8 | 130 | 166.6 | 0 | 0.85 / 5.23 | 353 to 353 | 823 to 825 | 3.99 |

- **429 responses.** None in these runs. The app allows 30 questions a minute for each account, so 200 accounts can send 6,000. Before the changes a run of 30 seconds stayed below that. Afterwards such runs reached it: at 4, 16 and 32 connections, 6,000 were answered and 18,580, 29,626 and 26,532 were refused with 429. Those rates mostly count refusals, so they are not used, and the later runs last 15 seconds.
- **Settings changed for the test.** The daily limits (60 calls for a person, 2,000 for the service) were raised, or they would have ended the runs. The limit by the minute was left alone.

**The bottleneck before.** The agents service, not the API, which used under half a core. A sample of its threads every 4 ms, at 16 connections, found the event loop busy 94.5% of the time, and 82% of all samples were in making the model's client: reading certificates (77.0%) and proxy settings (5.0%).

**The bottleneck after.** The one thread that embeds questions: busy in 90.6% of samples. The event loop is at 70.2%. More processes would raise the ceiling, at about 0.2 to 0.8 GB each. With the real model, the wait for the model decides the rate; that was not measured.

## C. Ingest

Four threads, stand-in generation, through the app's own code. Load 3.82 at the start of both runs.

| Measure | Value |
|---|---|
| 800 documents into an empty index | 33.8 s: 23.7 documents and 69.3 passages a second |
| Highest memory of the agents service | 792 MB |
| One document again, in a live account of 50 | p50 46.2 ms, p95 62.2 ms |
| One account of 50 rebuilt from MongoDB | 0.16 s |
| The whole index, 10,000 documents, rebuilt from MongoDB | 21.6 s |
| Highest memory of the agents service during the rebuild | 216 MB |
| Search alone, over HTTP | p50 9.0 ms, p95 14.8 ms |
| Search during a bulk ingest (232 questions) | p50 10.2 ms, p95 18.4 ms, p99 22.3 ms |

The first full ingest, before the changes, ran at 18.7 documents a second (`docs/retrieval-evaluation.md`, A). It was longer and ran beside other work, so the two rates are not a before and after. A rebuild is fast because the vectors are kept in MongoDB and are not made again.

## D. Changes made

| Change | Before | After | Trade-off |
|---|---|---|---|
| Read the certificates once for all model clients (`e8d0832`) | Making a client 4.9 ms. 16 connections: 131 to 139 requests a second, p95 147 to 175 ms | 0.27 ms. 235 to 252 requests a second, p95 81 to 89 ms | Certificates changed on disk are seen after a restart. Certificate checks stay on. Vertex Express keeps the SDK's own way |
| Four threads at most for the sentence model (`b811aef`) | 41 ms of processor time for a question after a pause. One connection: 92 requests a second, p95 13.0 ms | 30 ms. 132 requests a second, p95 9.5 ms | None measured. Vectors are identical |

At 4 connections the second change gave 246 to 265 requests a second; at 16 and 32 the difference is within the spread between runs (235 to 252, and 236 to 238).

**Accuracy after both:** hybrid recall@5 73.3, as before; leakage count 0.

**Threads of the sentence model**

| Threads | Question, p50 ms | After a pause of 15 ms, p50 ms | Processor time after a pause, ms | Passages a second |
|---|---|---|---|---|
| 1 | 2.66 | 10.99 | 10.7 | 31 |
| 2 | 2.02 | 2.16 | 11.5 | 51 |
| 3 | 1.84 | 2.01 | 20.5 | 65 |
| **4** | 1.74 | 1.94 | 29.7 | 70 |
| 6 | 1.89 | 1.94 | 55.6 | 69 |
| 10 (before) | 1.85 | 1.98 | 41.3 | 66 |

**Candidates not tried, and why**

| Candidate | Reason |
|---|---|
| A cache of question embeddings | Embedding is now the limit, but a cache helps only when the same question returns, and nothing shows how often it does. The questions here repeat, so a test would have flattered it |
| Batching during ingest | Measured in `docs/RETRIEVAL-DESIGN.md`: no gain at this length |
| float16 vectors in memory | Dense search is 0.05 ms, and float16 is slower on this processor (same document) |
| Keeping each account's vectors together | Already so: one file and one array for each account |
| Allow-list of a very large account | 18 ms at 10,000 uploads, 0.6 ms at 50. Not worth a change at expected sizes |

## Not measured

- A real deployment host, Linux, or fewer cores.
- The first download of the sentence model, and the network time to the model.
- Load with the real model.
- Accounts whose vectors do not fit in memory together.
- The load tests ran beside the client that made the load, on the same ten cores.
- Uploading a real file with the shared certificates: not tested live. The live calls above used `/answer` only.
