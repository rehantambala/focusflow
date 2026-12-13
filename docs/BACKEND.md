# FocusFlow back end

## Routes

Generated from the code by `node scripts/routes.mjs`; do not edit the table by hand.

<!-- routes:start -->
| Service | Method | Path | Who | Limit | Source |
|---|---|---|---|---|---|
| API | GET | `/api/health` | public | none | server/index.js:56 |
| API | POST | `/api/auth/register` | public | registerByIp | server/index.js:253 |
| API | POST | `/api/auth/login` | public | signInByIp, signInByAccount | server/index.js:260 |
| API | POST | `/api/auth/google` | public | signInByIp | server/index.js:266 |
| API | POST | `/api/auth/logout` | signed in | none | server/index.js:275 |
| API | PATCH | `/api/me` | signed in | perUser | server/index.js:277 |
| API | DELETE | `/api/me` | signed in | deleteLimit | server/index.js:291 |
| API | POST | `/api/upload` | signed in | uploadLimit | server/index.js:313 |
| API | DELETE | `/api/decks/:id` | signed in | perUser | server/index.js:349 |
| API | GET | `/api/decks` | signed in | perUser | server/index.js:354 |
| API | GET | `/api/today` | signed in | perUser | server/index.js:358 |
| API | POST | `/api/review` | signed in | perUser | server/index.js:362 |
| API | GET | `/api/session` | signed in | perUser | server/index.js:381 |
| API | POST | `/api/results` | signed in | perUser | server/index.js:402 |
| API | POST | `/api/reflections` | signed in | perUser | server/index.js:407 |
| API | GET | `/api/progress` | signed in | perUser | server/index.js:409 |
| API | GET | `/api/confidence` | signed in | perUser | server/index.js:416 |
| API | GET | `/api/calibration` | signed in | perUser | server/index.js:417 |
| API | GET | `/api/plan` | signed in | perUser | server/index.js:418 |
| API | GET | `/api/analysis` | signed in | perUser | server/index.js:420 |
| API | POST | `/api/plan/rebuild` | signed in | perUser | server/index.js:432 |
| API | GET | `/api/plan/settings` | signed in | perUser | server/index.js:450 |
| API | PUT | `/api/plan/ratings` | signed in | perUser | server/index.js:453 |
| API | GET | `/api/syllabus/:id` | signed in | perUser | server/index.js:455 |
| API | GET | `/api/plan/feasibility` | signed in | perUser | server/index.js:457 |
| API | PATCH | `/api/plan/day` | signed in | perUser | server/index.js:460 |
| API | POST | `/api/test/submit` | signed in | planLimit | server/index.js:466 |
| Agents | POST | `/summarise` | agents token | one job slot per model call | agents/service.py:99 |
| Agents | POST | `/explain` | agents token | one job slot per model call | agents/service.py:115 |
| Agents | POST | `/tag` | agents token | one job slot per model call | agents/service.py:141 |
| Agents | GET | `/jobs/{job_id}` | agents token | none | agents/service.py:167 |
| Agents | GET | `/health` | public | none | agents/service.py:174 |
<!-- routes:end -->

The API also serves Socket.io study rooms (`room:join`, `room:leave`, `room:progress`) and sends `job` events while an upload or a plan is being made.

## MongoDB collections

- `users`: one account: sign-in data, exam, exam date, language, time zone, timetable and reflections.
- `decks`: one upload: summary, outline, flashcards with their FSRS memory, questions, status and the stored file's key.
- `results`: one row per topic of one attempt; unique on user, attempt and topic.
- `attempts`: one row per answered question: choice, certainty, error type, outcome and marks.
- `scores`: the marks of one paper under the learner's exam rule.
- `agentcalls`: one row per job sent to the agents: route, upload, calls, retries, fallback, model, time taken, the hash of the request and its result.
- `ratelimits`: request counts, only when `RATE_LIMIT_STORE=mongo`.

## Data flow, steps 3 to 10 of the brief

3. `POST /api/upload` checks the request, creates a `decks` row with status `stored`, answers 202 and writes the file to disk or S3.
4. The API extracts the text and calls `POST /summarise`; the CrewAI Summariser returns a summary and outline.
5. In the same request the Quiz agent turns them into flashcards and questions.
6. The output is checked and saved on the `decks` row (status `ready`); the file stays on disk or S3.
7. A starting timetable is built in code and saved on the user; `GET /api/plan` and `GET /api/today` show it.
8. `GET /api/session` and `POST /api/review` drive study (FSRS); `POST /api/test/submit` marks a paper in code.
9. The Analyst (`server/analyst.js`) works out weak topics from the stored answers and the planner rebuilds the timetable; both are code, and no model chooses a day. `GET /api/analysis` returns the figures.
10. The API may call `POST /explain` once for a note of at most 60 words about the weak topics. The plan is saved whether or not that call succeeds.

## Model calls

| Limit | Setting | Default |
|---|---|---|
| Model calls per account in 24 hours, retries included | `AGENTS_DAILY_CALLS` (API) | 60, our own choice |
| Completed model calls by one agents process, for a measured run | `AGENTS_LIVE_CALL_LIMIT` (agents) | no limit |
| Calls tried in that run, failures included | `AGENTS_LIVE_ATTEMPT_LIMIT` (agents) | 20 when the limit above is set |
| Output tokens (summariser, quiz, tagger, note) | `agents/schemas.py` | 8192, 12288, 6144, 2048 |

- The same request from the same person is answered from the stored result without a call. Deleting an upload removes its stored result.
- After the cards are written, one `POST /tag` call files them under units of the learner's syllabus. An id that is not in the syllabus file is ignored, and a card without one stays unmapped. Cards made before this are not sent.
- One upload is one request per agent. The first 24,000 characters go together; the material is never sent a chunk at a time.
- The summary, quiz, tag and note answers must match a response schema.

## What could fail

1. An upload runs inside the API process: a restart loses it, and it is marked failed only after 20 minutes.
2. In-flight attempts, busy uploads and study rooms are held in memory, so they are not shared between API processes.
3. When all agent job slots are taken the agents answer 429, and that upload is marked failed rather than queued.
4. Model output that is not valid JSON fails the whole job; nothing is repaired or partly kept.
5. Only the first 24,000 characters of the material reach the model; `coverage` records how much was read.
6. YouTube transcripts depend on a third party and can be refused at any time.
7. `POST /api/test/submit` holds the request open while the model answers, for up to three minutes.
8. Rate limits are counted per process unless `RATE_LIMIT_STORE=mongo`.
9. Deleting an account reports stored files it could not remove, but nothing retries the removal.
10. Backups, database encryption and monitoring are left to the host and are not set up in this repository.

## Uploads and limits

Accepted: PDF, DOCX, PPTX, TXT, MD, PNG and JPEG. The name and the first bytes must agree. DOC and PPT are refused with advice to save as DOCX or PPTX.

Where the "too large" messages came from: the API's upload handler (multer, 25 MB: "That file is larger than 25 MB.", now 50 MB with advice) and its JSON body parser (100 kB: "That request is too large."). The client and the agents service had no such message.

| Limit | Value | Set by | Where enforced |
|---|---|---|---|
| File size | 50 MB | `MAX_UPLOAD_MB` | API (multer), agents (`/extract`, `/read-pages`), client (before sending) |
| Pages or slides (sections in DOCX) | 300 | `MAX_PAGES` | agents (`extract.py`) |
| Text kept from one file | 1,500,000 characters | `MAX_CHARS` | API |
| Office file unzipped / entries | 200 MB / 2,000 | `MAX_UNZIPPED_MB`, `MAX_ZIP_ENTRIES` | agents |
| Extraction time / memory | 60 s / 1,536 MB | `EXTRACT_SECONDS`, `EXTRACT_MEMORY_MB` | agents (child process) |
| Model calls for one upload | 12 (retries are not counted) | `MAX_UPLOAD_CALLS` | API; above it the learner chooses chapters |
| Pages per reading call / parts per notes call | 15 (agents accept 20) / 5 | code (`ingest.js`) | API |
| Size of one part | 12,000 characters (about 3,000 tokens, our default) | code (`ingest.js`) | API |
| Text sent to the summariser in one request | 1,000,000 characters | code (`safety.py`) | agents |
| Pasted text / JSON body | 100,000 characters / 100 kB | code | API |
| Least text to study from | 200 characters | code | API |
| Files per account / being read at once | 40 / 2 | code | API |
| Uploads per hour / completed model calls per day | 15 / 60 | code, `AGENTS_DAILY_CALLS` | API |

How a file is read: `POST /extract` reads it in a child process with no model call (pypdfium2 for PDF pages, MarkItDown's converters for DOCX and PPTX). A PDF page with under 200 characters of text, or mostly unreadable or vowel-less letter runs (a sign of a legacy Hindi or Telugu font; a heuristic), is marked weak, as are pictures and, on request, every page of a PDF. Weak pages go to Gemini through the Files API (inline in Vertex express mode), and the uploaded copy is deleted after the call. The route each page took (`local`, `model`, `failed`) is stored in the `materials` collection.

Model calls for a 100-page file with a text layer (about 2,500 characters a page, stand-in test): 5 for notes on 25 parts, 3 for summary, questions and the second check, 1 for syllabus tags: 9. A 100-page scan would need 7 more for reading, so the learner is asked to choose chapters first.

Docling could replace `agents/extract.py`: anything that returns `{"unit", "pages": [{"n", "text", "route"}]}` fits. It is not installed.

## Per-user and per-day limits

Every limit that applies to one person, or to one day. "Rolling" windows count back from now; "calendar day" limits reset at midnight in the learner's saved time zone (India when none is saved).

| Limit | Value | Resets | Where set | On reaching it |
|---|---|---|---|---|
| Completed model calls | 60 a day | 00:00, learner's zone | `AGENTS_DAILY_CALLS` (`server/index.js`) | Running uploads pause ("Paused: today's allowance …") and resume after the reset; other model actions are refused with the same reason |
| Model call attempts, failures included | 180 a day (3 × the above) | 00:00, learner's zone | `AGENTS_DAILY_ATTEMPTS` | As above; guards against repeated failing requests |
| Gemini's per-day quota | set by Google for the key | 00:00 Pacific time (13:30 IST) | Google AI Studio | Not retried; the upload pauses until then; recorded as `limit: "gemini-day"` |
| Retries on 429, 500, 503, 504 | 3, then 1 fallback call | each call | `FOCUSFLOW_MAX_ATTEMPTS` (at most 4 attempts), `FOCUSFLOW_FALLBACK_MODEL` (`agents/retry.py`) | The job fails; a 429 is recorded as `limit: "gemini-rate"` |
| Model calls for one upload | 12 | each upload | `MAX_UPLOAD_CALLS` (`server/ingest.js`) | The learner chooses chapters |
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

How the allowance is counted: `AgentCall` records each job's calls, whether it completed, and which limit stopped it (`ours`, `gemini-day`, `gemini-rate`). Only calls in completed jobs count towards the 60; every call counts towards the attempts cap. Answers served from the stored result cost nothing. Materials shows "AI actions left today: n of N" from `GET /api/allowance`, the same count.

How a paused upload resumes: its file and extracted text are kept. After the reset it is started again by the five-minute sweep in the API, or sooner when the learner opens Materials; "Try again" is hidden until the reset time has passed. Notes already written for its parts are reused, so finished work is not paid for twice.

## Sources of cards and questions

Each card and question carries `src`: the upload (`material`), the page, slide, section or part, and a quoted span of at most 200 characters. The API looks for the span in that page's own text after evening out spacing, curly quotes, dashes, dollar signs, words split at a line end and letter case. A span found on another page corrects the number. Items whose span is not found are dropped; if none can be confirmed, all are kept and marked unverified. `GET /api/decks/:id/pages/:n` returns the page.

## Kinds of question

GATE: single choice (mcq), multiple select (msq) and numerical (nat). JEE Main: mcq and nat. Every other exam: mcq. After generation one call answers all the new questions without their keys; a question it answers differently is dropped, and the deck records how many (`solver`). If that call fails the questions are kept and `checked` is 0. A second model agreeing is not proof that a key is right.

