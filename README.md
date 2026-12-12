# FocusFlow

FocusFlow is a study planner for Indian exams (GATE, JEE, NEET and university semester exams). A student uploads notes or a YouTube link, and the system extracts key points, writes flashcards and practice questions, schedules reviews and builds a timetable back from the exam date. Explanations are available in English, Hindi and Telugu. It is a working prototype, and `docs/STATUS.md` states what has and has not been checked.

## Features

Built:
- Sign-in by email and password, or Google (when configured), and an exam date.
- Upload of PDF, text or Markdown files, or a YouTube link; extraction of key points; flashcards and multiple-choice questions.
- Spaced review scheduled by FSRS, with a certainty level recorded for each answer.
- A daily plan and a timetable to the exam date, rebuilt after a mock test.
- Marking under the learner's exam rule (JEE Main, GATE; the sources of the amounts are cited in the code), mock tests saved as they are answered with a "Resume test" offer, an optional "How sure are you?" question, four recall ratings, and a retention target that rises towards the exam date.
- Practice sessions, a mock test, and a progress view by topic and week.
- Study rooms that show presence and progress counts only.
- An evening colour scheme, reduced-motion support, and English, Hindi and Telugu text for part of the interface.

Planned (not built): a mobile application, and generation of multiple-select and numerical questions (the scorer for them exists).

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
| `GEMINI_API_KEY`, `FOCUSFLOW_MODEL`, `GEMINI_VERTEX_EXPRESS` | model access |
| `FOCUSFLOW_FALLBACK_MODEL`, `FOCUSFLOW_MAX_ATTEMPTS` | retries on 429, 500, 503 and 504: at most eight attempts, then one on the fallback model |
| `MONGO_URL`, `AGENTS_URL`, `PORT` | connections |
| `AGENTS_TOKEN`, `JWT_SECRET` | shared secrets |
| `NODE_ENV`, `CORS_ORIGIN`, `TRUST_PROXY`, `SERVE_CLIENT`, `RATE_LIMIT_STORE`, `PWNED_CHECK` | production |
| `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID` | Google sign-in |
| `S3_BUCKET`, `S3_ENDPOINT`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `UPLOAD_DIR` | file storage |

See `docs/CONNECTIONS.md` for how to set up each connection.

## Tests

```
cd server && npm run lint && npm test
cd client && npm run lint && npm test
cd agents && .venv/bin/python -m unittest discover -s tests
```

Browser checks use Python Playwright and are described in `docs/OPERATIONS.md` and `tests/browser/`.

## Folder layout

- `client/`: React interface (`src/Shell.jsx`, `Session.jsx`, `Test.jsx`, `Landing.jsx`, `style.css`).
- `server/`: Express API, plan rules, security helpers, tests with stand-in models.
- `agents/`: FastAPI service for the four agents, input checks, tests.
- `scripts/`: `dev.mjs` (start everything), `check.mjs` (check connections).
- `tests/browser/`: page-movement and screen checks.
- `docs/`: `STATUS.md`, `CONNECTIONS.md`, `OPERATIONS.md`.

## Known limits

The free Gemini tier allows few requests a day, so uploads can fail with a quota error. Translation quality has not been reviewed. Several items are unverified; see `docs/STATUS.md`.

## Author

Rehan Tambala

## Licence

MIT. See `LICENSE`.
