# FocusFlow

A study coach for GATE, JEE, NEET and university semester exams. Explanations come in English, Hindi or Telugu. Read `docs/STATUS.md` first: it says what works, how that was checked and what has not been.

Flow (numbers match the user-story diagram): 1 sign in and exam date, 2 upload, 3 Express stores the file and creates a job, 4 Summariser and 5 Quiz agent (CrewAI),
6 MongoDB and S3, 7 daily plan, 8 study and mock test, 9 Analyst and 10 Planner (AutoGen). Study rooms use Socket.io. All four agents call Gemini.

## Connections

    browser (React, Vite)  --/api, /socket.io-->  API (Express, port 4000)  --x-agents-token-->  agents (FastAPI, port 8001)  -->  Gemini
                                                  |-- MongoDB (MONGO_URL)                          CrewAI: Summariser, Quiz agent
                                                  |-- S3 or UPLOAD_DIR                             AutoGen: Analyst, Planner

Only the API writes learner data. The agents return JSON that the API validates. Code, not a model, does spaced repetition (FSRS), the timetable, scoring and session choice.
One file configures everything: copy `.env.example` to `.env` in the project root. The agents service, the API and the client all read it.

## Run
Needs Node 20.19 or later (the server uses Mongoose 9) and Python 3.11, 3.12 or 3.13. CrewAI does not install on Python 3.14, which is the default on some new Macs: create the agents' environment with `python3.12 -m venv .venv` (or 3.13) instead.

    cp .env.example .env                     # set GEMINI_API_KEY, MONGO_URL, AGENTS_TOKEN and JWT_SECRET
    cd agents && python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt && cd ..
    (cd server && npm install) && (cd client && npm install)
    node scripts/dev.mjs                      # starts agents, API and client; prints the three addresses
    node scripts/check.mjs                    # reports each connection: API, database, agents, key loaded

`node scripts/check.mjs` reads `AGENTS_TOKEN` from `.env` and sends it, because the health endpoints show the model and whether a key is loaded (never the key) only to a caller that holds the token. Anyone else sees `{"ok": true}`.
The agents service listens on 127.0.0.1 only (`scripts/dev.mjs` starts it that way). If calls return 401 or 403 with a key that begins "AQ.", set `GEMINI_VERTEX_EXPRESS=true`.
Optional: `S3_BUCKET` with AWS credentials (`S3_ENDPOINT` for an S3-compatible store), `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`, `FOCUSFLOW_MODEL` (default `gemini-3.8-flash`).

Never commit `.env`. It is in `.gitignore` and is not part of `focusflow.zip`.

## Putting it online
Set `NODE_ENV=production`. The API then refuses to start without `JWT_SECRET` and `AGENTS_TOKEN`, and so does the agents service without `AGENTS_TOKEN`. Build the client (`cd client && npm run build`) and the API serves it, with a content security policy, from the same address as `/api`, so no CORS setting is needed.
Start the agents with `python -m uvicorn service:app --host 127.0.0.1 --port 8001` (never on a public address), put the API behind HTTPS, and set `TRUST_PROXY` to the number of proxies in front of it so that rate limits count real visitors.
The rate limits and the duplicate-submit guard are held in the memory of one API process. With more than one process, set `RATE_LIMIT_STORE=mongo` to share the rate limits through MongoDB, and note that the duplicate guard is then backed only by the unique index on results (built at start-up; a warning is logged if it cannot be built because duplicates already exist). Run `cd server && MONGODB_URI=... npm run probe` against your database first: it checks the shared store and the index in a scratch database and removes it afterwards.
Signing in sets an `HttpOnly`, `SameSite=Strict` cookie (`Secure` in production); the browser app keeps no sign-in secret in `localStorage`. Scripts may still send `Authorization: Bearer <token>`. Use fresh values for `JWT_SECRET` (32 or more characters) and `AGENTS_TOKEN` (16 or more); production refuses to start with shorter ones.
`PWNED_CHECK=true` refuses passwords that appear in published breaches (five characters of a hash are sent to haveibeenpwned.com). Run `npm audit` in `server` and `client` and `pip-audit -r agents/requirements.txt` before each release.

## Tests
    cd client && npm test && npm run lint     # colours, quotations, dates, sessions, motion, sign-in client, page movement rules, interface text
    cd server && npm test && npm run lint    # plan-day rules, input checks, the shared rate-limit store, and every route against stand-in models (no database needed)
    cd server && MONGODB_URI=mongodb://127.0.0.1:27017 npm run probe    # the same store and the unique index against a real MongoDB, in a scratch database
    cd agents && pip install -r requirements-dev.txt && python -m unittest discover -s tests -v    # what the agents accept and return, and their token check

Screens (no database or model needed; the API is answered from fixtures in the browser):
    cd client && npm run build && cd dist && python3 -m http.server 4173 --bind 127.0.0.1 &
    pip install playwright && python3 tests/browser/render_screens.py desktop && python3 tests/browser/render_screens.py phone

Movement between pages (forward, back, reduced motion, scroll on return), measured in Chrome with the animations paused part-way:
    python3 tests/browser/transitions.py desktop && python3 tests/browser/transitions.py phone

The same screens under the production headers (content security policy and the rest), served by the API itself:
    node server/tests/serve_stubbed.mjs 4180 &
    BASE=http://127.0.0.1:4180/ python3 tests/browser/render_screens.py desktop

Whole stack with a stand-in model (no key needed): run `uvicorn mock_gemini:app --app-dir server/tests --port 8010`, start the agents with
`GEMINI_API_KEY=test GEMINI_API_BASE=http://127.0.0.1:8010`, run MongoDB (or FerretDB) and an S3-compatible server such as moto, then `cd server && node tests/e2e_api.mjs`.

## Design
Colours and type follow the Topas Print system: cream `#FBFAF4`, oxblood `#7C1820`, crimson `#B21236`, teal `#1D5F61`, amber `#FEB914`; Archivo (expanded), Barlow Condensed and Source Sans 3.
Each screen sits on one ground (Today amber, Plan, Materials and Rooms teal, Progress crimson, the rest cream), and an evening palette replaces all of them after 9 pm unless switched off.
`client/src/tokens.test.js` checks the contrast of every text pair on every ground. Buttons are tickets, links are wavy, lists are ruled; there is no sidebar and no 3D.
The landing page shows one quotation a day (`client/src/quotes.js`, each with a note on how it was checked).

## Movement between pages
Going forward (to a page further right in the navigation, or into a session, a length choice or a mock test) the new page slides in from the right over the old one, which drifts left and dims. Going back (to a page further left, or out of those) the page you are leaving slides away to the right and the earlier page settles into place from the left. Signing in moves forward and signing out moves back. The browser's Back and Forward buttons follow the same rules and return each page to where it was scrolled. With reduced motion (the system setting, or Settings, Motion) only a short fade is used. It uses the browser's View Transitions API (`client/src/nav.js`); where that is missing the new page eases in from the matching side without the old page leaving.

## Notes
- A session is sized by time (10, 15, 25 or 40 minutes). A recall card asks for an answer and a certainty level first. Marks: right 1, 2 or 3; wrong 0, minus 2 or minus 6. A confident error returns tomorrow and in a week.
- Each plan task carries one reason. A day can be completed, deferred, shortened or skipped; nothing counts what was missed.
- Study rooms share only how many items each member has finished, listed alphabetically.
