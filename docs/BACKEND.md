# FocusFlow back end

## Routes

Generated from the code by `node scripts/routes.mjs`; do not edit the table by hand.

<!-- routes:start -->
| Service | Method | Path | Who | Limit | Source |
|---|---|---|---|---|---|
| API | GET | `/api/health` | public | none | server/index.js:56 |
| API | POST | `/api/auth/register` | public | registerByIp | server/index.js:244 |
| API | POST | `/api/auth/login` | public | signInByIp, signInByAccount | server/index.js:251 |
| API | POST | `/api/auth/google` | public | signInByIp | server/index.js:257 |
| API | POST | `/api/auth/logout` | signed in | none | server/index.js:266 |
| API | PATCH | `/api/me` | signed in | perUser | server/index.js:268 |
| API | DELETE | `/api/me` | signed in | deleteLimit | server/index.js:282 |
| API | POST | `/api/upload` | signed in | uploadLimit | server/index.js:304 |
| API | DELETE | `/api/decks/:id` | signed in | perUser | server/index.js:340 |
| API | GET | `/api/decks` | signed in | perUser | server/index.js:345 |
| API | GET | `/api/today` | signed in | perUser | server/index.js:349 |
| API | POST | `/api/review` | signed in | perUser | server/index.js:353 |
| API | GET | `/api/session` | signed in | perUser | server/index.js:372 |
| API | POST | `/api/results` | signed in | perUser | server/index.js:393 |
| API | POST | `/api/reflections` | signed in | perUser | server/index.js:398 |
| API | GET | `/api/progress` | signed in | perUser | server/index.js:400 |
| API | GET | `/api/confidence` | signed in | perUser | server/index.js:407 |
| API | GET | `/api/calibration` | signed in | perUser | server/index.js:408 |
| API | POST | `/api/plan/initial` | signed in | perUser | server/index.js:409 |
| API | GET | `/api/plan` | signed in | perUser | server/index.js:413 |
| API | POST | `/api/plan/rebuild` | signed in | perUser | server/index.js:421 |
| API | GET | `/api/plan/settings` | signed in | perUser | server/index.js:439 |
| API | PUT | `/api/plan/ratings` | signed in | perUser | server/index.js:442 |
| API | GET | `/api/syllabus/:id` | signed in | perUser | server/index.js:444 |
| API | GET | `/api/plan/feasibility` | signed in | perUser | server/index.js:446 |
| API | PATCH | `/api/plan/day` | signed in | perUser | server/index.js:449 |
| API | POST | `/api/test/submit` | signed in | planLimit | server/index.js:455 |
| Agents | POST | `/summarise` | agents token | one job slot per model call | agents/service.py:117 |
| Agents | POST | `/plan` | agents token | one job slot per model call | agents/service.py:133 |
| Agents | POST | `/explain` | agents token | one job slot per model call | agents/service.py:169 |
| Agents | POST | `/tag` | agents token | one job slot per model call | agents/service.py:195 |
| Agents | GET | `/jobs/{job_id}` | agents token | none | agents/service.py:221 |
| Agents | GET | `/health` | public | none | agents/service.py:228 |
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
9. The planner rebuilds the timetable in code from the chapter ratings and the results; no model chooses a day.
10. The API may call `POST /explain` once for a note of at most 60 words about the weak topics. The plan is saved whether or not that call succeeds.

## Model calls

| Limit | Setting | Default |
|---|---|---|
| Model calls per account in 24 hours, retries included | `AGENTS_DAILY_CALLS` (API) | 60, our own choice |
| Completed model calls by one agents process, for a measured run | `AGENTS_LIVE_CALL_LIMIT` (agents) | no limit |
| Calls tried in that run, failures included | `AGENTS_LIVE_ATTEMPT_LIMIT` (agents) | 20 when the limit above is set |
| Turns in the Analyst and Planner chat | fixed | 2 |
| Output tokens (summariser, quiz, analyst, planner, tagger, note) | `agents/schemas.py` | 8192, 12288, 4096, 16384, 6144, 2048 |

- The same request from the same person is answered from the stored result without a call. Deleting an upload removes its stored result.
- After the cards are written, one `POST /tag` call files them under units of the learner's syllabus. An id that is not in the syllabus file is ignored, and a card without one stays unmapped. Cards made before this are not sent.
- One upload is one request per agent. The first 24,000 characters go together; the material is never sent a chunk at a time.
- The Summariser, Quiz and Planner answers must match a response schema.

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
