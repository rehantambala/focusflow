# FocusFlow

FocusFlow is a study planner for Indian exams (GATE, JEE, NEET and university semester exams). A student uploads notes or a YouTube link, and the system extracts key points, writes flashcards and practice questions, schedules reviews and builds a timetable back from the exam date. Explanations are available in English, Hindi and Telugu. It is a working prototype, and `docs/STATUS.md` states what has and has not been checked.

## Screens

Taken with a throwaway account and stand-in study content; no model was called for them. The evening colours appear because of the hour at which they were taken.

| Landing | Today | Practice |
|---|---|---|
| ![Landing page](docs/screenshots/landing.jpg) | ![Today screen](docs/screenshots/today.jpg) | ![Practice screen](docs/screenshots/practice.jpg) |

## Features

Built and covered by automated tests with stand-in models:
- Sign-in by email and password, or Google when configured; an exam and its date; data export and account deletion.
- Upload of PDF, Word, PowerPoint, text, Markdown, PNG or JPEG files, or a YouTube link; summaries, a topic tree, flashcards, and single-answer, multiple-select and numerical questions.
- Spaced review scheduled by FSRS, with a stated certainty for each answer; a daily plan and a timetable back from the exam date, rebuilt after a mock test.
- Marking by exam rule (JEE Main, GATE, NEET; the NEET figures are UNVERIFIED for 2027), mock tests timed by the server at the pace of the exam (no timer where its duration is not known) that can be resumed, mistake tags and reporting of faulty questions.
- Progress by topic, including how well stated certainty matches results.
- Study rooms with presence, progress counts, a shared timer and short messages that are not stored.
- An evening colour scheme, reduced-motion support, and an interface in English, Hindi and Telugu.

Unverified or not finished:
- The live journey has passed once on 2026-12-13, through the fallback model after the main model refused requests with code 429.
- The quality of generated questions and of Hindi and Telugu text has not been reviewed by a person.
- Google sign-in, cloud file storage and hosting have not been checked against the live services in this work.
- There is no password reset. What the public pages say is listed with its proof in `docs/CLAIMS.md`.
- No mobile application (deferred).

## Architecture

```mermaid
flowchart LR
  B[Browser: React and Vite] -->|/api and /socket.io| A[API: Express, port 4000]
  A -->|x-agents-token| G[Agents: FastAPI, port 8001]
  G --> M[Gemini]
  A --> D[(MongoDB)]
  A --> F[(Disk or S3)]
```

The API is the only writer of learner data. The agents return JSON that the API validates. Code, not a model, does scheduling, the timetable, scoring and session choice.

## Quick start

Needs Node 20.19 or later, Python 3.11 to 3.13 (CrewAI does not install on 3.14) and a running MongoDB.

```
cp .env.example .env                  # then set the four required values in .env
cd agents && python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt && cd ..
(cd server && npm install) && (cd client && npm install)
mongod                                # in a separate terminal, if MongoDB is not already running
node scripts/dev.mjs                  # starts the agents, the API and the client
node scripts/check.mjs                # reports each connection
```

The client is at http://localhost:5173. Never commit `.env`.

## Configuration

Names only. Values go in `.env` at the project root. Required: `GEMINI_API_KEY`, `MONGO_URL`, `AGENTS_TOKEN`, `JWT_SECRET`.

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY`, `FOCUSFLOW_MODEL`, `GEMINI_VERTEX_EXPRESS` | model access; the main model is `gemini-3.5-flash-lite` and the fallback `gemini-3.8-flash` unless set |
| `FOCUSFLOW_FALLBACK_MODEL`, `FOCUSFLOW_MAX_ATTEMPTS` | retries on 429, 500, 503 and 504: at most four attempts, then one on the fallback model. When a model's quota for the day is used up, the work moves to the fallback |
| `LOCAL_TAGGER`, `LOCAL_TAGGER_SECONDS` | topic tags made on this machine; `off` sends every card to the model |
| `MONGO_URL`, `AGENTS_URL`, `PORT` | connections |
| `AGENTS_TOKEN`, `JWT_SECRET` | shared secrets |
| `NODE_ENV`, `CORS_ORIGIN`, `TRUST_PROXY`, `SERVE_CLIENT`, `RATE_LIMIT_STORE`, `PWNED_CHECK` | production |
| `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID` | Google sign-in |
| `S3_BUCKET`, `S3_ENDPOINT`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `UPLOAD_DIR` | file storage |

See `docs/CONNECTIONS.md` for how to set up each connection.

## Scripts

```
npm run verify                    # linters, all tests, stand-in journey, bundle budget, accessibility; writes docs/TEST_REPORT.md
node scripts/smoke_live.mjs       # one short text file through the real model, about four calls; see docs/SMOKE.md
node scripts/e2e_live.mjs         # one learner journey against the running app and the real model
node scripts/stub_e2e.mjs         # the same journey with a temporary database and a stand-in for the agents
node scripts/agent_report.mjs     # model calls, cache hits, retries, failures and latency by agent
node scripts/backup.mjs           # database backup; see docs/OPERATIONS.md
node scripts/reports.mjs          # questions that learners have reported
```

Browser checks use Python Playwright: see `tests/browser/`. Deployment is described in `docs/DEPLOY.md`; nothing has been deployed by this work.

## Folder layout

- `client/src/`: React interface. `main.jsx`, `App.jsx`, `Shell.jsx` (signed-in frame) and `style.css` are at the top.
  - `landing/`: the signed-out page. `screens/`: one file for each signed-in screen. `ui/`: shared components.
  - `lib/`: logic without a screen, such as API calls, dates and session rules. `theme/`: colours, evening sky and motion.
  - `lang/`: English, Hindi and Telugu text.
- `client/tests/`: client unit tests.
- `server/`: Express API. `index.js` holds the routes.
  - `study/`: scheduling, marking, plans and syllabuses. `intake/`: upload checks and the upload steps. `core/`: security, rate limits and room codes.
  - `tests/`: tests with stand-in models. `uploads/`: files on disk, not tracked.
- `agents/`: FastAPI service for the study agents, input checks, tests.
- `scripts/`: start, check, verify, backup and report scripts.
- `tests/browser/`: screen, motion and accessibility checks.
- `docs/`: `STATUS.md`, `CONNECTIONS.md`, `OPERATIONS.md`, `DEPLOY.md`, `TEST_REPORT.md`.

## Known limits

- There is no password reset. A learner who forgets a password cannot recover the account; signing in with Google, where it is set up, is the only way round it.
- Uploaded files are kept on the server's own disk (`UPLOAD_DIR`) until the R2 or S3 keys are set (`S3_BUCKET` and the rest). On a host that clears its disk at each restart or deployment those files are lost. Files already on disk are not moved to the bucket when the keys are added.
- A YouTube link is studied from its captions, read with the `youtube-transcript` package. A card from a video opens the second its words begin at. A video without captions says so and takes pasted notes in its place, and YouTube may refuse requests from a hosted server.
- The free Gemini tier allows few requests a day, so an upload can be paused until the allowance resets.
- The Hindi and Telugu wording has not been reviewed by a native speaker. Syllabus chapter names stay in English.
- Several items are unverified; see `docs/STATUS.md`. For a short live check, see `docs/SMOKE.md`.

## Author

Rehan Tambala

## Licence

MIT. See `LICENSE`.
