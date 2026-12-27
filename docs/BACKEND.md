# FocusFlow back end

## Routes

Generated from the code by `node scripts/routes.mjs`; do not edit the table by hand.

<!-- routes:start -->
| Service | Method | Path | Who | Limit | Source |
|---|---|---|---|---|---|
| API | GET | `/api/health` | public | none | server/index.js:73 |
| API | POST | `/api/auth/register` | public | registerByIp | server/index.js:448 |
| API | POST | `/api/auth/login` | public | signInByIp, signInByAccount | server/index.js:455 |
| API | POST | `/api/auth/google` | public | signInByIp | server/index.js:461 |
| API | POST | `/api/auth/logout` | signed in | none | server/index.js:478 |
| API | POST | `/api/auth/password` | signed in | passwordLimit | server/index.js:481 |
| API | GET | `/api/me` | signed in | perUser | server/index.js:491 |
| API | PATCH | `/api/me` | signed in | perUser | server/index.js:492 |
| API | PATCH | `/api/me/preferences` | signed in | writeLimit | server/index.js:509 |
| API | GET | `/api/me/week` | signed in | perUser | server/index.js:517 |
| API | GET | `/api/me/export` | signed in | exportLimit | server/index.js:536 |
| API | DELETE | `/api/me` | signed in | deleteLimit | server/index.js:547 |
| API | POST | `/api/upload` | signed in | uploadLimit | server/index.js:891 |
| API | POST | `/api/decks/:id/retry` | signed in | uploadLimit | server/index.js:927 |
| API | POST | `/api/decks/:id/process` | signed in | uploadLimit | server/index.js:943 |
| API | POST | `/api/decks/:id/every` | signed in | uploadLimit | server/index.js:954 |
| API | DELETE | `/api/decks/:id` | signed in | perUser | server/index.js:1001 |
| API | POST | `/api/ask` | signed in | askLimit | server/index.js:1006 |
| API | POST | `/api/decks/:id/refile` | signed in | refileLimit | server/index.js:1053 |
| API | GET | `/api/decks/:id/gaps` | signed in | perUser | server/index.js:1061 |
| API | GET | `/api/decks/:id/calls` | signed in | perUser | server/index.js:1064 |
| API | GET | `/api/decks/:id/steps` | signed in | perUser | server/index.js:1067 |
| API | GET | `/api/decks` | signed in | perUser | server/index.js:1069 |
| API | GET | `/api/allowance` | signed in | perUser | server/index.js:1073 |
| API | GET | `/api/today` | signed in | perUser | server/index.js:1077 |
| API | POST | `/api/review` | signed in | perUser | server/index.js:1083 |
| API | GET | `/api/decks/:id/pages/:n` | signed in | perUser | server/index.js:1107 |
| API | GET | `/api/session` | signed in | perUser | server/index.js:1113 |
| API | POST | `/api/results` | signed in | perUser | server/index.js:1153 |
| API | POST | `/api/answers` | signed in | writeLimit | server/index.js:1163 |
| API | POST | `/api/reflections` | signed in | reflectLimit | server/index.js:1176 |
| API | POST | `/api/me/look-back` | signed in | writeLimit, reflectLimit | server/index.js:1180 |
| API | POST | `/api/me/step` | signed in | writeLimit, reflectLimit | server/index.js:1183 |
| API | GET | `/api/progress` | signed in | perUser | server/index.js:1185 |
| API | GET | `/api/progress/sessions` | signed in | perUser | server/index.js:1191 |
| API | GET | `/api/progress/exam` | signed in | perUser | server/index.js:1201 |
| API | GET | `/api/confidence` | signed in | perUser | server/index.js:1206 |
| API | POST | `/api/report` | signed in | reportLimit | server/index.js:1207 |
| API | POST | `/api/mistakes` | signed in | writeLimit | server/index.js:1264 |
| API | GET | `/api/mistakes` | signed in | perUser | server/index.js:1276 |
| API | POST | `/api/mistakes/:id/attempt` | signed in | writeLimit | server/index.js:1285 |
| API | GET | `/api/mistakes/topics` | signed in | perUser | server/index.js:1298 |
| API | GET | `/api/calibration` | signed in | perUser | server/index.js:1300 |
| API | GET | `/api/plan` | signed in | perUser | server/index.js:1302 |
| API | GET | `/api/analysis` | signed in | perUser | server/index.js:1304 |
| API | POST | `/api/plan/rebuild` | signed in | rebuildLimit | server/index.js:1322 |
| API | GET | `/api/plan/settings` | signed in | perUser | server/index.js:1343 |
| API | PUT | `/api/plan/ratings` | signed in | perUser | server/index.js:1346 |
| API | GET | `/api/syllabus/:id` | signed in | perUser | server/index.js:1348 |
| API | GET | `/api/plan/feasibility` | signed in | perUser | server/index.js:1350 |
| API | POST | `/api/plan/explain` | signed in | explainLimit | server/index.js:1354 |
| API | PATCH | `/api/plan/day` | signed in | perUser | server/index.js:1368 |
| API | POST | `/api/test/submit` | signed in | planLimit | server/index.js:1374 |
| API | POST | `/api/rooms` | signed in | roomCreateLimit | server/index.js:1407 |
| API | POST | `/api/rooms/join` | signed in | roomJoinLimit | server/index.js:1411 |
| Agents | POST | `/summarise` | agents token | one job slot per model call | agents/service.py:236 |
| Agents | POST | `/check` | agents token | one job slot per model call | agents/service.py:257 |
| Agents | POST | `/extract` | agents token | one job slot per model call | agents/service.py:418 |
| Agents | POST | `/read-pages` | agents token | one job slot per model call | agents/service.py:439 |
| Agents | POST | `/digest` | agents token | one job slot per model call | agents/service.py:494 |
| Agents | POST | `/explain` | agents token | one job slot per model call | agents/service.py:519 |
| Agents | POST | `/explain-plan` | agents token | one job slot per model call | agents/service.py:544 |
| Agents | POST | `/tag` | agents token | one job slot per model call | agents/service.py:575 |
| Agents | POST | `/passages` | agents token | one job slot per model call | agents/service.py:646 |
| Agents | POST | `/index` | agents token | one job slot per model call | agents/service.py:662 |
| Agents | POST | `/index/remove` | agents token | one job slot per model call | agents/service.py:670 |
| Agents | POST | `/search` | agents token | one job slot per model call | agents/service.py:679 |
| Agents | POST | `/answer` | agents token | one job slot per model call | agents/service.py:691 |
| Agents | GET | `/jobs/{job_id}` | agents token | none | agents/service.py:722 |
| Agents | GET | `/health` | public | none | agents/service.py:732 |
<!-- routes:end -->

The API also serves Socket.io study rooms (`room:join`, `room:leave`, `room:progress`) and sends `job` events while an upload or a plan is being made.

## MongoDB collections

- `users`: one account: sign-in data, exam, exam date, language, time zone, timetable and reflections.
- `decks`: one upload: summary, outline, flashcards with their FSRS memory, questions, status and the stored file's key.
- `results`: one row per topic of one attempt; unique on user, attempt and topic.
- `attempts`: one row per answered question: choice, certainty, error type, outcome and marks.
- `scores`: the marks of one paper under the learner's exam rule.
- `agentcalls`: one row per job sent to the agents: route, upload, calls, retries, fallback, model, time taken, the hash of the request and its result.
- `passages`: the text of each upload cut for searching, with a vector for each passage. Not in the export, which already holds the text.
- `removals`: index rows still to be removed by the agents service: the name of an index file and an upload id, until it is done.
- `ratelimits`: request counts, only when `RATE_LIMIT_STORE=mongo`.

## Data flow, steps 3 to 10 of the brief

3. `POST /api/upload` checks the request, creates a `decks` row with status `stored`, answers 202 and writes the file to disk or S3.
4. The API extracts the text and calls `POST /summarise`; the CrewAI Summariser returns a summary and outline.
5. In the same request the Quiz agent turns them into flashcards and questions.
6. The output is checked and saved on the `decks` row (status `ready`); the file stays on disk or S3.
7. A starting timetable is built in code and saved on the user; `GET /api/plan` and `GET /api/today` show it.
8. `GET /api/session` and `POST /api/review` drive study (FSRS); `POST /api/test/submit` marks a paper in code.
9. The Analyst (`server/study/analyst.js`) works out weak topics from the stored answers and the planner rebuilds the timetable; both are code, and no model chooses a day. `GET /api/analysis` returns the figures.
10. The API may call `POST /explain` once for a note of at most 60 words about the weak topics. The plan is saved whether or not that call succeeds.

## Model calls

| Limit | Setting | Default |
|---|---|---|
| Model calls per account in 24 hours, retries included | `AGENTS_DAILY_CALLS` (API) | 60, our own choice |
| Completed model calls by one agents process, for a measured run | `AGENTS_LIVE_CALL_LIMIT` (agents) | no limit |
| Calls tried in that run, failures included | `AGENTS_LIVE_ATTEMPT_LIMIT` (agents) | 20 when the limit above is set |
| Output tokens (summary and questions together, tagger, note, second check) | `agents/schemas.py` | 20480, 6144, 2048, 8192 |
| Model calls running at once, for every request together | `AGENTS_CONCURRENCY` (agents) | 2 |
| Requests waiting for the model before new ones are refused | `AGENTS_MAX_WAITING` (agents) | 50 |

- The same request from the same person is answered from the stored result without a call. Deleting an upload removes its stored result.
- After the cards are written, `POST /tag` files them under units of the learner's syllabus on the agents' own machine; only the cards it is not sure of go to the model, in one call (see "Topic tags made locally"). An id that is not in the syllabus file is ignored, and a card without one stays unmapped. Cards made before this are not sent.
- One global queue in the agents service (`ModelQueue` in `service.py`) runs every model request, first come, first served, `AGENTS_CONCURRENCY` at a time. A 429 with Retry-After holds the whole queue for that long (at most 300 s). A waiting upload shows "Queued, 2 ahead." (from `GET /jobs/{id}`).
- One CrewAI agent writes the summary, mind map, cards and questions in one structured call per group of parts (up to 120,000 characters a group). The second check runs once for the questions of every group (`POST /check`), and syllabus tags at most once at the end. The first group is shown as soon as it is written; a group that fails is recorded on the deck (`progress`), and "Try again" writes only the groups not yet done. Each group's answer is kept by the hash of its text, so a retry or a second upload of the same file does not pay again. A limit reached after the first group does not pause the file: what was written stays, and "Try again" continues after the reset.
- The summary, quiz, tag and note answers must match a response schema.

## What could fail

1. An upload runs inside the API process: a restart loses it, and it is marked failed only after 20 minutes.
2. In-flight attempts, busy uploads and study rooms are held in memory, so they are not shared between API processes.
3. When all agent job slots are taken the agents answer 429, and that upload is marked failed rather than queued.
4. Model output that is not valid JSON fails the whole job; nothing is repaired or partly kept.
5. Groups of parts are independent: when one fails the others are still written and shown. `progress` holds how many are done and, for each failed group, its pages, size and reason; "Try again" writes only those. Cards already studied keep their review dates.
6. YouTube transcripts depend on a third party and can be refused at any time.
7. `POST /api/test/submit` holds the request open while the model answers, for up to three minutes.
8. Rate limits are counted per process unless `RATE_LIMIT_STORE=mongo`.
9. Deleting an account reports stored files it could not remove, but nothing retries the removal.
10. Backups, database encryption and monitoring are left to the host and are not set up in this repository.

## Uploads and limits

Accepted: PDF, DOCX, PPTX, XLSX, CSV, TXT, MD, PNG and JPEG. The name and the first bytes must agree. DOC, PPT and XLS are refused with advice to save as DOCX, PPTX or XLSX; XLSM (and an XLSX holding macros) is refused.

Where the "too large" messages came from: the API's upload handler (multer, 25 MB: "That file is larger than 25 MB.", now 50 MB with advice) and its JSON body parser (100 kB: "That request is too large."). The client and the agents service had no such message.

| Limit | Value | Set by | Where enforced |
|---|---|---|---|
| File size | 50 MB | `MAX_UPLOAD_MB` | API (multer), agents (`/extract`, `/read-pages`), client (before sending) |
| Pages or slides (sections in DOCX) | 300 | `MAX_PAGES` | agents (`extract.py`) |
| Text kept from one file | 1,500,000 characters | `MAX_CHARS` | API |
| Office file unzipped / entries | 200 MB / 2,000 | `MAX_UNZIPPED_MB`, `MAX_ZIP_ENTRIES` | agents |
| Reading time per page / per upload / memory | 30 s / 300 s / 1,024 MB | `PAGE_SECONDS`, `EXTRACT_SECONDS`, `EXTRACT_MEMORY_MB` | agents (child process); a page over its limit is failed with a reason, the rest are read |
| Model calls for one upload | 12 (retries are not counted) | `MAX_UPLOAD_CALLS` | API; above it the learner chooses chapters |
| Pages per reading call | 15 (agents accept 20) | code (`ingest.js`) | API |
| Text per summary-and-questions call (one group) | 120,000 characters | code (`ingest.js`, `groupChars`) | API |
| Spreadsheet sheets / rows / columns | 20 / 2,000 / 50 each; stored values only, external links never followed | code (`extract.py`) | agents |
| Size of one part | 12,000 characters (about 3,000 tokens, our default) | code (`ingest.js`) | API |
| Text sent to the summariser in one request | 1,000,000 characters | code (`safety.py`) | agents |
| Pasted text / JSON body | 100,000 characters / 100 kB | code | API |
| Least text to study from | 200 characters | code | API |
| Files per account / being read at once | 40 / 2 | code | API |
| Uploads per hour / completed model calls per day | 15 / 60 | code, `AGENTS_DAILY_CALLS` | API |

How a file is read: `POST /extract` reads it page by page in a child process, with no model call (`agents/cascade.py`, supervised by `read_file_pages` in `agents/service.py`). Each PDF page takes the first route that reads it with enough confidence: the text layer (pypdfium2, route `local`); the layout engine EdgeParse for pages with headings, tables, columns or formulas when `DOC_ENGINE=deep` (the default; `layout`); local OCR with RapidOCR for pages without a usable text layer (`ocr`); otherwise the page is marked `weak` and the model reads its picture (`model`). Confidence comes from the amount of text, the share of unreadable marks, how much of the page is pictures, the density of maths symbols and the OCR engine's own confidence. Devanagari is never read locally (local OCR measured a character error rate of 0.50 on our fixtures). "Read every page with the model (uses more of your allowance)" sends every PDF page to the model; it is off by default. A page that takes longer than `PAGE_SECONDS` (30) or ends the reader (a crash, or more than `EXTRACT_MEMORY_MB`) is recorded as `failed` with its reason, and reading carries on after it; `EXTRACT_SECONDS` (300) bounds one upload, and pages not reached are failed with that reason. Per-page results (route, confidence, reason, headings) are kept in `materials`; "Try again" reads only the failed pages again. Each upload logs and stores its pages per route (`coverage.routes`). PPTX: speaker notes and tables through MarkItDown (python-pptx); a slide of pictures only is read by local OCR. Headings from the layout engine split the parts for notes and, when there are three or more, become the outline (mind map). The engines were chosen by measurement on code-made fixtures only (`.claude/plan/BAKEOFF.md`); correct reading of every file is not guaranteed.

Model calls per file type and size. Counted with stand-in agents (`server/tests/ingest.test.mjs`) for 20 and 100 text pages; the other rows are computed by `estimateCalls` in `ingest.js`, which decides the call cap, and were not counted on a run. A row with "reading" assumes every page needs the model; local OCR pages need none.

| File | Size | Reading | Summary and questions | Second check | Tags (with a syllabus) | Total |
|---|---|---|---|---|---|---|
| PDF with a text layer | 20 pages | 0 | 1 | 1 | 1 | 3 (counted) |
| PDF with a text layer | 100 pages | 0 | 3 | 1 | 1 | 5 (counted) |
| PDF with a text layer | 300 pages | 0 | 7 | 1 | 1 | 9 |
| Scanned PDF read by local OCR | 20 pages | 0 | 1 | 1 | 1 | 3 |
| Scanned PDF the model must read | 20 pages | 2 | 1 | 1 | 1 | 5 |
| Scanned PDF the model must read | 100 pages | 7 | 3 | 1 | 1 | 12 |
| Word, PowerPoint, Excel or CSV, about 2,500 characters a unit | 20 units | 0 | 1 | 1 | 1 | 3 |
| Plain text or Markdown | 50,000 characters | 0 | 1 | 1 | 1 | 3 |
| Plain text or Markdown | 500,000 characters | 0 | 5 | 1 | 1 | 7 |

The Tags column is the most it can be: no call is made when the local tagger is sure of every card. The call cap still counts one.

Before this change a 100-page text PDF took 9 calls (5 for notes, 3 inside `/summarise`, 1 for tags) and 20 pages took 4.

Docling was measured and not chosen (see `.claude/plan/BAKEOFF.md`).

## Topic tags made locally

`agents/tagger.py` compares each card with the syllabus by multilingual sentence vectors, on the CPU, in one thread. A unit is known by its topic lines and the single phrases in them; the API now sends those lines to `/tag`, and they are not sent to Gemini. A card is filed when its best unit has a likeness of at least 0.85 and leads the second by at least 0.01. The other cards go to Gemini in one call. If that call fails, the local tags are kept, and the call is recorded as not completed.

| Item | Value |
|---|---|
| Model | `intfloat/multilingual-e5-small`, 8-bit ONNX, MIT, at a fixed revision |
| Download, once, on first use | 118.3 MB model and 17.1 MB tokeniser (135.4 MB), into the Hugging Face cache (`HF_HOME`) |
| Memory | the agents process peaked at 811 MB with it and 223 MB before it was loaded |
| Settings | `LOCAL_TAGGER=off` sends every card to Gemini; `LOCAL_TAGGER_SECONDS` (45) is how long a request waits for the local answer |

Until the download has finished, and where the model cannot be loaded, every card goes to Gemini as before. A failed load is tried again after ten minutes.

Measured on 2026-12-17 with `tests/fixtures/measure_tagging.py` on an Apple silicon Mac; no call to Gemini. The cards are code-made (`tests/fixtures/tagging_cards.py`). The thresholds were chosen on 73 other English cards. Shares are of all cards, including those that fit no unit.

| Held-out cards | Filed here, right | Filed here, wrong | Sent to the fallback | Files that still need a call | Time per file |
|---|---|---|---|---|---|
| English, 84 cards, 8 files (JEE Main and GATE CS) | 55 (65%) | 6 (7%) | 23 (27%) | 7 of 8 | 42 ms |
| Hindi, 24 cards, 2 files (JEE Main) | 4 (17%) | 0 | 20 (83%) | 2 of 2 | 56 ms |
| Telugu, 24 cards, 2 files (JEE Main) | 5 (21%) | 1 (4%) | 18 (75%) | 2 of 2 | 56 ms |

Two models compared through fastembed 0.10.0 on the same cards. The thresholds of each were chosen on the tuning cards by one rule: the most cards filed right while at least 96% of those filed are right.

| Model | Download | Time per file (English) | Peak memory | English: right / wrong / fallback | Hindi | Telugu |
|---|---|---|---|---|---|---|
| multilingual-e5-small, 8-bit | 135 MB | 35 ms | 630 MB | 65% / 7% / 27% | 4% / 0% / 96% | 4% / 0% / 96% |
| the same with the thresholds in use | 135 MB | 34 ms | 630 MB | 65% / 7% / 27% | 17% / 0% / 83% | 21% / 4% / 75% |
| paraphrase-multilingual-MiniLM-L12-v2 | 252 MB | 72 ms | 815 MB | 62% / 19% / 19% | 21% / 12% / 67% | 4% / 29% / 67% |

- The first file after a start also waits for the model to load (0.4 s) and the syllabus to be read (2.6 s for JEE Main, 0.5 s for GATE CS).
- One unsure card is enough for a call, so most files still make one, with fewer cards in it. The fixture files mix up to twelve units each. The share for real files is UNVERIFIED.
- Hindi and Telugu: UNVERIFIED beyond these small sets, whose wording no native speaker has reviewed.
- UNVERIFIED: how often Gemini is right on the same cards, and the scores on an Intel or AMD host, where 8-bit arithmetic can differ slightly.

## Per-user and per-day limits

Every limit that applies to one person, or to one day. "Rolling" windows count back from now; "calendar day" limits reset at midnight in the learner's saved time zone (India when none is saved).

| Limit | Value | Resets | Where set | On reaching it |
|---|---|---|---|---|
| Completed model calls | 60 a day | 00:00, learner's zone | `AGENTS_DAILY_CALLS` (`server/index.js`) | Running uploads pause ("Paused: today's allowance …") and resume after the reset; other model actions are refused with the same reason |
| Model call attempts, failures included | 180 a day (3 × the above) | 00:00, learner's zone | `AGENTS_DAILY_ATTEMPTS` | As above; guards against repeated failing requests |
| Gemini's per-day quota, for each model | set by Google for the key | 00:00 Pacific time (13:30 IST) | Google AI Studio | Not retried on that model: the work moves to the fallback model until the reset. The upload pauses only when both are used up, and names both; recorded as `limit: "gemini-day"` with `spent` |
| Retries on 429, 500, 503, 504 | 3 (1 for a 503), then 1 fallback call; a job that has failed makes no more calls | each call | `FOCUSFLOW_MAX_ATTEMPTS` (at most 4 attempts), `FOCUSFLOW_MODEL` (default `gemini-3.5-flash-lite`), `FOCUSFLOW_FALLBACK_MODEL` (default `gemini-3.8-flash`) (`agents/retry.py`) | The job fails; a 429 is recorded as `limit: "gemini-rate"` |
| Model calls for one upload | 12 | each upload | `MAX_UPLOAD_CALLS` (`server/intake/ingest.js`) | The learner chooses chapters |
| Uploads | 15 an hour | rolling hour | code (`uploadLimit`) | Refused with a message |
| Files being read at once | 2 | when one finishes | code (`MAX_BUSY`) | Refused with a message |
| Files kept | 40 | when one is deleted | code (`MAX_DECKS`) | Refused with a message |
| Plan rebuilds / plan explanations | 12 / 10 an hour | rolling hour | code (`planLimit`, `explainLimit`) | Refused with a message |
| Data downloads | 10 an hour | rolling hour | code (`exportLimit`) | Refused with a message |
| Requests of any kind | 900 in 15 minutes | rolling 15 minutes | code (`perUser`) | Refused with a message |
| Account deletion attempts | 8 an hour (failures only) | rolling hour | code (`deleteLimit`) | Refused with a message |
| Sign-in failures | 8 in 15 minutes per address and connection; 150 an hour per address; 100 in 15 minutes per connection | rolling | code (`signInByAccount`, `signInByIp`) | Refused with a message |
| Accounts created | 20 an hour per connection | rolling hour | code (`registerByIp`) | Refused with a message |
| Uploads and model work per connection | 120 an hour each | rolling hour | code (`uploadByIp`, `modelByIp`) | Refused with a message |
| Study rooms | 2 per person, 40 members each | when left | code (`MAX_ROOMS_EACH`, `MAX_MEMBERS`) | Refused with a message |

How the allowance is counted: `AgentCall` records each job's calls, whether it completed, and which limit stopped it (`ours`, `gemini-day`, `gemini-rate`). Only calls in completed jobs count towards the 60; every call counts towards the attempts cap. Answers served from the stored result cost nothing. Materials shows "AI actions left today: n of N" from `GET /api/allowance`, the same count. `AgentCall.attempts` holds one row for each attempt: seconds waited, outcome and model.

How a paused upload resumes: its file and extracted text are kept. After the reset it is started again by the five-minute sweep in the API, or sooner when the learner opens Materials; "Try again" is hidden until the reset time has passed. Notes already written for its parts are reused, so finished work is not paid for twice.

## Sources of cards and questions

Each card and question carries `src`: the upload (`material`), the page, slide, section or part, and a quoted span of at most 200 characters. The API looks for the span in that page's own text after evening out spacing, curly quotes, dashes, dollar signs, words split at a line end and letter case. A span found on another page corrects the number. Items whose span is not found are dropped; if none can be confirmed, all are kept and marked unverified. `GET /api/decks/:id/pages/:n` returns the page.

## Kinds of question

GATE: single choice (mcq), multiple select (msq) and numerical (nat). JEE Main: mcq and nat. Every other exam: mcq. After generation one call answers all the new questions without their keys; a question it answers differently is dropped, and the deck records how many (`solver`). If that call fails the questions are kept and `checked` is 0. A second model agreeing is not proof that a key is right.

