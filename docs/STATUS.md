# FocusFlow status, 10 December 2026

This page says what has been checked, how, and what has not. Nothing here is claimed without a check you can re-run.

## What changed in this release

- All four agents now call Gemini (`agents/gemini.py`). CrewAI uses its Gemini provider; AutoGen uses a small client written for it. One `.env` at the project root configures the agents, the API and the client.
- The interface was rebuilt from the approved mockups: Topas colours and fonts, ticket buttons, wavy links, ruled lists, a new logo, a landing page with a daily quotation, and no sidebar or 3D.
- Answers are recorded one by one with certainty and a learner-confirmed error type; the Analyst receives them by topic.
- A day in the plan can be completed, deferred, shortened or skipped (`PATCH /api/plan/day`). Every plan task carries a one-line reason.
- Sessions can be 10, 15, 25 or 40 minutes. The evening before the exam shows only a light review of confident errors.
- Signing in now sets an `HttpOnly`, `SameSite=Strict` cookie; the browser app keeps no sign-in secret. Changes made with the cookie need an `x-requested-with: focusflow` header, which the app sends and a page on another site cannot add. Deleting an account asks for the password (or a sign-in within ten minutes for Google accounts).
- Movement between pages: a short fade, with 16 px of travel when going into or out of a length choice, a test or a session; the header stays still (see `docs/OPERATIONS.md`, "Movement between pages").
- A second review (the terminal paste from your Mac session) was applied; see "Second review" below. Every call to Gemini now stops after 90 seconds and every agent job after 170, and the client and server are linted in CI.
- A security review (16 findings) was applied; see "Security review" below. It raises the minimum Node version to 20.19 and moves the server to Mongoose 9, Multer 2 and Vite 6.

## Added on 11 December 2026

Built, and how each was checked:

- Four recall ratings (Again, Hard, Good, Easy), mapped to the four ts-fsrs ratings. Stored reviews keep their numbers. Unit tests (`server/tests/fsrs.test.mjs`, `client/tests/session.test.js`); Chromium and WebKit renders of the review screen.
- The Plan page offers "Add study material" when no material is ready. Client unit test of the rule; Chromium render.
- Exam marking rules as data (`server/study/exams.js`): JEE Main and GATE, with the certainty marking kept as the default for every other exam. A pure scorer for `mcq`, `msq` and `nat`. `POST /api/test/submit` marks from the answers in the learner's own decks, not from the browser's claim, and stores the outcome, marks and penalty for each answer and one `Score` per paper. The results page shows the rule in one line. Unit and route tests with stand-in models.
- Mock tests are kept as they are answered, with the time spent, on the device (`client/src/lib/testdraft.js`). After a reload the page offers "Resume test" or "Discard it". A second submit of a finished paper returns 409; a paper whose plan failed can be sent again. Unit tests, route tests, and `tests/browser/resume.py` (Chromium).
- A confidence question that can be skipped on flashcards. A practice question needs an answer and a certainty before it can be checked, and both can be changed until then. A skipped answer is stored with certainty 0, is not scored by certainty, and is left out of the certainty figures. Progress shows how many answers in the last seven days were marked Certain and were incorrect, computed from stored attempts only. Unit and route tests; `tests/browser/confidence.py` (Chromium).
- The retention target rises in a straight line from the library default (0.9) to 0.95 over the last 30 days before the exam date (`retentionFor` in `server/study/fsrs.js`). The two numbers are our defaults, not from research. Unit tests, including that a higher target schedules the same card sooner.
- Browser checks on Chromium and WebKit at 390 px and desktop width, including the pressed state of the ticket (`tests/browser/press.py`).

Not verified, from this work:

- Firefox is untested. Playwright's Firefox does not start on this machine ("Could not find profile folder"), also with a fresh profile directory (retried 2026-12-12).
- WebKit is an approximation of Safari, not Safari. Back now returns the Plan to within 2 px of where it was left, on desktop and phone widths in WebKit and Chromium (`tests/browser/transitions.py`, 2026-12-12). The restore no longer glides: it asks for no animation, despite the page's smooth scrolling.
- The marking amounts were unverified when this was written; see 12 December below.
- Multiple-select and numerical questions are scored by the scorer but no such questions are generated yet.
- The autosave of mock tests is on the device only, not on the server. A paper does not follow the learner to another device.
- The Score, the new Attempt fields and `/api/confidence` against a real MongoDB. Stand-in models only.
- The rising retention target changes real due dates only after real reviews; its effect on recall was not measured, and no claim is made about learning outcomes.
- A live call to Gemini was not made in this work.

## Added on 12 December 2026

| Gap | State | How it was checked |
|---|---|---|
| Marking rules | Closed. JEE Main: NTA Information Bulletin 2027, section 2.4, pp. 16-17. GATE: https://gate2027.iitm.ac.in/question_paper_pattern. Verified by the project owner; NEET has no rule. Numerical keys are ranges | `cd server && npm test` |
| Gemini 429, 500, 503, 504 | Closed. At most eight attempts, then one on the fallback model; `AgentCall` records calls and fallback; the job shows "retrying". No live 503 was seen | `agents/tests/test_retry.py` (stubs, and a local stand-in under CrewAI and AutoGen), `server/tests/agentcall.test.mjs` |
| Live run, plan and weak topics | **Partly closed.** An earlier run passed 8 of 9 checks with real Gemini; the latest did not finish (see below). The feasibility report now exists | `node scripts/e2e_live.mjs` |
| S3 storage | S3 path verified against MinIO; R2 itself unverified. The app has no download route: the read-back used the S3 library | `server/tests/e2e_s3.mjs` |
| Google sign-in | Partly closed. Server checks audience, expiry, issuer and signature (stand-in certificates); button width checked with a stand-in script. No real sign-in | `server/tests/google.test.mjs`, `tests/browser/google_button.py` |
| YouTube transcripts | Closed for one video with captions and one that must fail | Run once by hand through the API |

Faults found and fixed on the way:
- On a real database a mock test could not be submitted, and the seven-day confidence figures failed: `sanitizeFilter` was treating the server's own `$in` and `$gt` as data. Stand-in models had hidden this.
- Deleting an account left the marks of its papers (`Score`) behind.
- CrewAI ran a failed task twice more, whatever the error.
- Helmet's default headers would have broken Google's sign-in pop-up when the server serves the client.

Still open: a real Google sign-in; R2; multiple-select and numerical questions are generated, checked by a second call and marked (2026-12-12, stand-in model only); the landing page scrolls sideways below 376 px wide.

## Goals, planner and limits (12 December 2026)

The goals and their proof are in `GOALS.md` (`node scripts/goals.mjs`); the routes, collections and limits are in `BACKEND.md`.

- Syllabus files for JEE Main Paper 1 (54 units: 14 mathematics, 20 physics, 20 chemistry) and GATE CS (General Aptitude, 4 units, and 10 technical sections), copied from the official 2027 documents. Where a formula or letter in the JEE text could not be read, it is left out and the topic says so. Each unit keeps its printed name and has a corrected `title` for display.
- A timetable worked out in code (`server/study/planner.js`) with a feasibility report. Its figures, such as 3 hours a topic and 3 hours a day, are our own defaults. Only the back end uses it: the app has no control for it yet.
- Stored results are reused for the same request, model calls are limited per day, and answers are capped and follow a response schema.

| Check | Result |
|---|---|
| Server tests and lint | Pass (127 tests) |
| Client tests and lint | Pass (48 tests; no client change) |
| Agents tests | Pass (54 tests) |
| `scripts/e2e_live.mjs` with real Gemini, limit 4 calls | **Fail.** Sign-up, upload (12 cards, 6 questions) and today's plan passed; Gemini answered 503 twice, the retries spent the limit and the Planner call was refused. The account was deleted with no records left |
| The same script with the local stand-in model | Pass (11 of 11). It found that a 6-hour goal was planned as 359 minutes; fixed, with a unit test, and rerun: 11 of 11 |

Not checked: the Planner's response schema and the new 30-day instruction against real Gemini and the feasibility checks in a real-model run.

## Planner in the app, topic tags, Analyst and heatmap (12 December 2026)

This supersedes what the section above says about the app not using the planner, and the earlier descriptions of an Analyst and Planner chat.

- Settings chooses a syllabus, a deadline, the study hours and chapter ratings, and builds the plan. Today shows one session and states any shortfall; the Plan lists what was left out and why.
- A mock test rebuilds the plan in code. The model may add one note of at most 60 words. The agent-to-agent chat and `/api/plan/initial` are removed.
- New cards are filed under syllabus units in one call per upload; earlier cards stay unfiled. `server/study/analyst.js` works out accuracy (an answer counts half as much each fortnight) and confident errors.
- The heatmap shows accuracy by chapter with a number in every cell and a table. It replaces the topic-by-week grid.

| Check, 12 December 2026 | Result |
|---|---|
| Server, client and agents tests; server and client lint | Pass (139, 63 and 46 tests) |
| `tests/browser/studyplan.py`, real database, no model, Chromium at 390 px, day and evening | Pass |
| `scripts/e2e_live.mjs` with real Gemini, limit 3 completed calls | Pass (13 of 13). The note call was refused by the limit, and the plan was still saved |
| One live tag call and one live note call | Pass: two computer science cards filed, a poetry card left unfiled; a Hindi note of 47 words |

Not checked: the note inside the live end-to-end run; filing real cards from a PDF that matches the syllabus; Telugu notes; WebKit, Firefox, real devices or a screen reader for the new screens; Hindi and Telugu interface text for the new screens, which is in English only.

## Checks run on this release

| Check | Result | Re-run with |
|---|---|---|
| Colour contrast of every text pair on every ground, and of the heatmap squares | Pass. Amber and crimson grounds reach 6.06 and 6.62 to 1 for body text: AA, not AAA | `node client/tests/tokens.test.js` |
| Quotations, dates, session marking, motion | Pass | `node client/src/{quotes,dates,session,motion}.test.js` |
| Interface text in three languages has the same keys | Pass (4 of 4) | `node --test client/tests/i18n.test.js` |
| Plan-day changes (complete, shorten, skip, defer, and the refusals) | Pass (9 of 9) | `node --test server/tests/planday.test.mjs` |
| API syntax | Pass | `node --check server/index.js` |
| Server: input checks (ids, emails, passwords, YouTube links, secrets) and every route that changed, run against stand-in models in production mode | Pass (61 of 61: 9 plan-day, 10 input checks, 37 routes, 5 shared rate-limit store). Four deliberate breakages (no id check, a Google sign-in that keeps the password, a sign-out that does nothing, query sanitising off) each made a test fail | `cd server && npm test` |
| Agents: what they accept and return, and their token check | Pass (34 of 34). Covers replies rebuilt from known fields with limits, dates, the token on both routes, health detail, the interactive pages off and start-up refused without a token in production, a busy answer (429), and failures that name neither the key nor internals | `cd agents && python -m unittest discover -s tests -v` |
| Client: cookie sign-in, the guard header, sign-out, a refused sign-in returning to the start | Pass (8 of 8) | `node --test client/tests/api.test.js` |
| Client: all tests (colours, quotations, dates, session marking, motion, interface text, sign-in client, page-movement rules) | Pass (25 of 25) | `cd client && npm test` |
| Page movement in Chrome, desktop and phone (2026-12-24) | 97 checks pass on each: swap, forward and back measured at the start, part-way through and at the end (distance, opacity and the ground behind), the header and tab bar still, no sideways scrollbar, direction removed afterwards, Back and Forward buttons, scroll returns to where it was, focus moves to the main area, reduced motion gives a 180 ms fade only, signing out and in only fade, and a fade of the main area where the API is taken away | `python3 tests/browser/transitions.py desktop` (and `phone`) |
| Lint | Clean, server and client | `npm run lint` in each |
| Known vulnerabilities in dependencies | None found in the server (0), the client (0) and the 171 installed Python packages (0), on 10 December 2026 | `npm audit` in `server` and `client`; `pip-audit --path <site-packages>` |
| The 28 screens served by the API in production mode, with its content security policy | No console errors, no layout or accessibility issues, desktop and phone. The browser was shown to block an inline script, a script from another site and a request to another site, and to allow a same-origin WebSocket | `node server/tests/serve_stubbed.mjs 4180`, then `render_screens.py` with `BASE` set |
| Agents through CrewAI and AutoGen against a stand-in Gemini server | `/summarise` and `/plan` returned valid, schema-checked JSON, including a reason per task; a call without the token returned 401 | Not repeatable: the stand-in Gemini server (`mock_gemini.py`) has been removed. Agent behaviour is now covered by `agents/tests` with stand-in models, and by `scripts/smoke_live.mjs` for live calls |
| Production build of the client | Builds | `cd client && npm run build` |
| 28 screens at 1440 and at 390 px, with the API answered from fixtures | No sideways overflow, no heading broken mid-word, every touch target at least 44 px, no console errors, no axe-core violations (WCAG 2.0 to 2.2 AA and best practice). Four faults found by this check were fixed: unstyled sign-in on the landing page, topic names broken in the heatmap, three headings broken mid-word, answer tags squeezing option text on phones | `python3 tests/browser/render_screens.py desktop` and `phone` |

The screen check proves layout and accessibility rules. It does not prove that the screens work against a real server.

## Real-database run (11 December 2026)

Run against a throwaway local MongoDB 9.0.2 (scratch port, deleted afterwards), the real CrewAI and AutoGen agents with the stand-in Gemini server, and disk storage. No real Gemini, S3 or Google sign-in was used. All secrets were synthetic.

| Check | Result | Re-run with |
|---|---|---|
| Shared rate-limit store and unique index on a real MongoDB | Pass (11 of 11). The probe's own fake clock started in 1970, so the TTL index deleted its counters at once and four checks failed; the clock now starts at the real time. The store itself was correct | `cd server && MONGODB_URI=mongodb://127.0.0.1:27017 npm run probe` |
| Whole stack journey (upload, cards, marking, plan, second account, seen indexes, account deletion; three identical submits at once give one 200 and two 409; strict exam date; deletion refused without or with a wrong password) | Pass on the last run of `scripts/stub_e2e.mjs`, against a temporary real mongod and a stand-in agents service. `server/tests/e2e_api.mjs` has been removed; its checks live in `scripts/e2e_live.mjs`. The session cookie (HttpOnly, SameSite, guard header), sign-out and rooms (token joins, no token refused, a non-member cannot write) are checked in the journey | `node scripts/stub_e2e.mjs` |
| Client handling of 409 (session results, mock test) and of 500, in a real browser | Pass (14 of 14): 200 and 409 look alike, 500 shows the warning and a retry button, a 409 on a test goes to the plan and clears the saved test | `python3 tests/browser/conflict.py` |
| Server tests | 61 of 61. One test failed whenever an agents service was running on the default port; it now uses an address that never answers | `cd server && npm test` |

Still not checked: real Gemini, real S3, Google sign-in, Safari and Firefox, the "twelve at once" claim across two API processes, and a real Hindi or Telugu reader. axe-core was not run in this session (no `AXE_JS`).

## Earlier end-to-end evidence (9 December)

The ten steps of the user-story diagram were driven end to end then, against a stand-in model, FerretDB and an S3-compatible server (moto), with the previous interface. **That run was repeated on 11 December (see "Real-database run")**; the table below is the older one, from before the move to Gemini, the new interface, the per-question records or the plan-day route. Treat the table as history. `server/tests/e2e_api.mjs` has been removed; its journey now lives in `scripts/e2e_live.mjs`, run through `scripts/stub_e2e.mjs`.

| # | Step | State on 9 December |
|---|---|---|
| 1 | Sign in, set exam date | Worked |
| 2 | Upload notes (PDF, text, Markdown) | Worked. A YouTube transcript was never fetched |
| 3 | Express stores the file and creates a job | Worked |
| 4 | Summariser (CrewAI) | Worked against the stand-in model |
| 5 | Quiz agent (CrewAI) | Worked against the stand-in model |
| 6 | MongoDB and S3 | Worked |
| 7 | Daily plan | Worked |
| 8 | Study and mock test | Worked |
| 9 | Analyst (AutoGen) | Worked against the stand-in model |
| 10 | Planner (AutoGen) | Worked against the stand-in model |

## The ten features

| Feature | State |
|---|---|
| Login with Google or email | Email built. Google built (token verified on the server; the button shows when `VITE_GOOGLE_CLIENT_ID` is set), never run against Google |
| Upload PDFs, notes, YouTube link | PDF, text, Markdown and YouTube transcripts built |
| Summaries and mind-map outlines | Built. The map is drawn from the headings of the file |
| Flashcards with spaced repetition | Built with FSRS (`ts-fsrs`) |
| AI mock tests with explanations | Built. Each answer carries a certainty level, an explanation and an error type the learner confirms |
| Exam-date adaptive timetable | Built: a starting plan, then rebuilt by the Planner after each test |
| English, Hindi, Telugu explanations | Agents are told the language. Interface text is translated for navigation and controls only; the rest is English. **No native speaker has reviewed the Hindi or Telugu**, and no real model output in either language has been seen |
| Live study rooms (Socket.io) | Built. Counts only, alphabetical, never ranked. Not re-run with the new interface |
| Weak-topic heatmap and dashboard | Built: topic by week with the number and the shade in each square |
| Flutter offline flashcards and nudges | **Not built.** Flutter could not be compiled where this was made |

## What students report, and what FocusFlow does about it

The evidence is limited: forums, Trustpilot, G2 and blogs, not a sample of all reviews.

| Complaint | What FocusFlow does | Confidence |
|---|---|---|
| Anki: a missed week becomes a frightening queue | Sessions of 10 to 40 minutes; most overdue first; no overdue count is shown; days can be shortened or deferred | Reasoned; not tested with students |
| Anki: making cards is tedious | Cards and questions are written from your own file | Built |
| Quizlet: spaced repetition behind a paywall, ads | No ads, nothing sold | n/a |
| Watching feels like studying | You answer and say how sure you are before the explanation | Supported by recall research; not tested here |
| Overconfidence under negative marking | Certainty marks (1, 2, 3 right; 0, minus 2, minus 6 wrong); confident errors return tomorrow and in a week | Calibration research only |
| Plans set once and ignored | Rebuilt from results; every task states its reason | Built |

Not claimed: that FocusFlow teaches better than these apps. No student has used it.

## Where the interface differs from the mockups

- On the crimson ground (Progress, session and test results) the ticket button is cream with oxblood text; the mockup's crimson button would vanish on crimson.
- Predict-first sits before the summary in Learn, so the guess is made before the answer is seen.
- The mockup said the order of topics comes "from exam weight". Exam weights are unverified, so it says "your topics and your recent answers".
- An error type is stored only after the learner confirms it. The suggestion is a rule on certainty, not a judgement.
- The smallest flag text is 11 px, not 10 px.
- On phones the sign-in comes above the quotation.
- The Progress heatmap drops weeks older than the oldest answer (never fewer than four columns).

## Security review (10 December)

The review text received was cut off: findings 1 and 2 were missing, and their subjects were taken from the "suggested order" list at its end (1: query-operator injection, 2: rate limits). The other fourteen were read in full. Each row says what changed in the code.

| # | Finding | Change |
|---|---|---|
| 1 | Query-operator injection (inferred) | Every filter value is treated as data (`sanitizeFilter`), unknown filter fields are dropped (`strictQuery`), and the body is type-checked before use: an object where a string is expected is refused |
| 2 | Rate limits (inferred) | Sign-in: 100 failures per 15 minutes per address, and per account 8 per 15 minutes per address plus 30 per hour overall. Registration 20 per hour per address. After sign-in: 900 requests per 15 minutes per person, 15 uploads and 12 plan rebuilds per hour. At most 40 uploads kept and 2 running at once per person. Bodies are limited to 100 KB and files to 25 MB |
| 3 | Email case; account takeover through Google | Addresses are lower-cased and trimmed everywhere, and existing ones are corrected at start-up. An account made with a password is not marked verified. If Google later confirms the same address, the password is removed, earlier sign-ins end and the data is kept |
| 4 | YouTube link check | https only, no user name or password, no odd port, an allowed host, and the parsed address is what is fetched. Refused with 400 before any job exists |
| 5 | Malformed ids caused 500 | Ids are checked (24 hexadecimal characters) before any query; deck, card and result ids and question numbers are clamped; a bad id gives 404 or 400 |
| 6 | Prompt injection into the agents | Material and notes go into the prompt inside a fence with a random marker; every reply is rebuilt field by field with a limit on each length and count, unknown fields are dropped, dates and task kinds are checked. The client never inserts model text as HTML. This reduces the risk; no fence stops a model obeying hidden text every time |
| 7 | Token in `localStorage`, 30 days | Seven days and revocable. Now an `HttpOnly`, `SameSite=Strict` cookie, renewed once a day (scripts using `Authorization: Bearer` get the new token in the `x-token` header). Revoked by: sign-out, removal of a password by Google sign-in, and account deletion each end every token for the account |
| 8 | CORS defaults | Production allows only the origins listed in `CORS_ORIGIN` (none by default, because the API serves the client). Development allows this computer only. Socket.io follows the same list |
| 9 | Agents service authentication optional | Production refuses to start without `AGENTS_TOKEN`; the token is compared in constant time; the service listens on 127.0.0.1; its interactive pages are off in production; one failure message names no internals and never the key |
| 10 | No security headers | `helmet` with an explicit content security policy (scripts only from this address, and Google's sign-in script when `GOOGLE_CLIENT_ID` is set), no framing, no sniffing, HSTS. Inline styles are allowed because React sets style attributes |
| 11 | Health disclosed model and key state | Strangers see `{"ok": true}`. Detail needs the token (or, outside production, a call from this computer) |
| 12 | Account deletion left data | Deletes decks, uploaded files (S3 or disk), results, every recorded answer and the account, and closes open connections. A file that could not be removed is counted in the reply and logged |
| 13 | Registration reveals accounts | The refusal no longer says the address is registered. **Only reduced**: a refusal still tells a person that the address cannot be used. Removing it needs email verification, which is not built |
| 14 | Password policy | Eight to 72 bytes (bcrypt reads only 72), a list of common passwords, repeats and sequences, and not the email address. Optional breach check (`PWNED_CHECK`) |
| 15 | Loose dependency ranges | Ranges are tied to the tested versions. Mongoose 9, Multer 2, Vite 6, `ws` pinned, `google-auth-library` 10; Python versions bounded |
| 16 | Upload accepts any `text` | Limited to 100,000 characters pasted, 1,000,000 characters read, and only `.pdf`, `.txt` and `.md` files |

Consequences to know about:
- **Signing out signs out every device** for that account.
- A person who registered with a password and later signs in with Google **loses the password** (their data stays). This is the price of closing the takeover in finding 3 without email verification.
- Accounts made before this release count as unverified until their owner signs in with Google once.
- Existing mixed-case addresses are corrected at start-up. If two clash after lower-casing, a warning (with account ids) is logged and one must be changed by hand.
- Node 20.19 or later is now required.

## Second review (10 December, from your Mac session)

The paste was cut off at the top: only items 2 to 5 of its numbered list were visible, together with "Remaining issues and risks (not fixed)", "Next actions before launch" and your last line, "fix the room display name leak". Your Mac copy has fixes that this copy did not, and they could not be read from here (the folder was not reachable). The four fixes visible in the paste were written again in this copy, so this zip stands alone. **Your Mac copy and this one now differ; merge them deliberately, do not copy one over the other.** The Mac copy had 44 server tests; this one has 61.

| Item in the paste | Change here |
|---|---|
| 2: twelve simultaneous identical submits stored twelve copies and double-counted progress | A submit is claimed per person and attempt while it runs; a second identical one gets 409. A stored attempt is recognised, and a unique index on (person, attempt, topic) catches what slips through. Twelve at once give one stored copy and eleven 409s (stand-in database) |
| 3: sockets stayed open after sign-out | Sign-out, and removal of a password by Google sign-in, close the account's open connections. A connection also ends when its sign-in expires |
| 4: dates such as `+010000-01-01`, `2027` and `Jan 5 2027 10:00 PST` were accepted | Only a real `YYYY-MM-DD`, today or later and within about five years |
| 5: any seven characters before the token authenticated | The `Authorization` header must be exactly `Bearer <token>` |
| Medium: the duplicate guard is in one process | Backed by the unique index (needs the probe run once against your database). **Still per process** for the in-flight claim |
| Medium: rate limits are per process | `RATE_LIMIT_STORE=mongo` shares them through MongoDB. Off by default; never run against a real MongoDB |
| Medium: rooms showed the email prefix as the name | A person with no name is shown as "Student" |
| Low: anyone can lock out a known email with 30 failures an hour | The per-account limit is now 150 an hour; the limit per address and account (8 per 15 minutes) still applies, so one attacker is still slowed. **Reduced, not removed** |
| Low: deleting an account needed no password | The password is required; Google accounts must have signed in within ten minutes |
| Low: the token was in `localStorage` | Replaced by the cookie |
| Low: sockets were not re-checked at expiry | They end at expiry, and room events check the sign-in |
| Low: raw error text from upload and test submit | Only messages written for the learner are shown; everything else is logged and replaced by a general message |
| Low: pasted text under 200 characters was accepted, then failed | Refused with 400 at once |
| Low: a failed save could leave an upload shown as "stored" | The deck is updated directly if saving it fails |
| Low: changing the exam date did not rebuild an agent-made plan | A changed date rebuilds the plan, and Settings says so |
| Low: nothing limited PDF reading time | 400 pages and 60 seconds |
| Next actions: lint and CI | ESLint on both sides and a workflow in `.github/workflows/ci.yml`. **Type-checking was not added**: the project has no TypeScript |
| Next actions: `pip-audit` | Re-run after this round on the agents' installed packages: no known vulnerabilities found |
| Next actions: run `scripts/e2e_live.mjs` against live services, a live Google sign-in | **Not done**; they need your services |

Found in this round and also fixed: a stalled Gemini call could hold an agent slot for ever (now 90 seconds a call, 170 a job, 504 on timeout); `/api/decks` sent each file's storage key; API answers are marked `no-store`; production refuses a `JWT_SECRET` under 32 or `AGENTS_TOKEN` under 16 characters; two sign-ups with the same Google address at once could fail with a 500; the "Skip to content" link changed the page address and could show the wrong page.

## Not verified

- A live call to Gemini. The workspace could not reach Google's API, so the key was never tested. Keys that begin "AQ." may need `GEMINI_VERTEX_EXPRESS=true`; check `GET /health` on the agents, then run one upload.
- Real MongoDB, S3, Google sign-in, YouTube transcripts, and the new routes (`/plan/day`, per-question storage) against a database. **Every security change was exercised against stand-in models only.** `server/tests/e2e_api.mjs` was updated for them (refusal of non-YouTube links, sign-out, case-insensitive sign-in, account deletion) and **has not been run**; it needs MongoDB and S3.
- The Google sign-in rules (new account, adoption of an unverified account, refusal of an unverified address) were tested with a stand-in for Google's token check, not against Google. The content security policy for Google's script was not tried in a browser.
- The breach check (`PWNED_CHECK`) was tested against a stand-in reply, never against haveibeenpwned.com.
- The start-up clean-up (lower-casing old addresses, failing uploads left "stored") ran against stand-ins only.
- The shared rate-limit store (`RATE_LIMIT_STORE=mongo`) and the unique index on results were tested against stand-ins only. `server/tests/probe_mongo.mjs` checks them against a real MongoDB; it has never been run.
- `server/tests/e2e_api.mjs` has been removed. Its checks for the strict exam date, the 409 on a simultaneous submit and the password on account deletion now run in `scripts/e2e_live.mjs` through `scripts/stub_e2e.mjs` (stand-in agents, real mongod, disk store). They have not been run against S3 or the live model.
- Page movement was checked in Chromium and WebKit; Firefox could not be started here and Safari itself was not tried; the fallback for a browser without View Transitions (the main area fades in) is tested in Chromium with the API taken away, not in a browser that lacks it.
- Failure to remove a stored file during account deletion was not simulated.
- Whether the study-room WebSocket passes the content security policy through a proxy or load balancer. It passed directly.
- The new interface driven by a real person through the real server, with a keyboard only, or with a screen reader. Safari and Firefox.
- Motion feel. The movement was measured and photographed part-way through in Chrome, but nobody has watched it at full speed. Content that loads after a page appears (lists from the server) arrives during or just after the movement, not before it.
- Quality of model output, in any language.
- Every quotation is checked only against search results, not the primary text. The Einstein line is a translation, and no work is named for the Tagore line. Five quotations means the rotation repeats every five days.

## Not built

- The Flutter app.
- A Quality evaluator and a Teach-back checker; a right-level ladder; fading of help on later topics.
- Overdue cards re-spread across days by the Planner.
- The "say why in one line" box in the mock test is for the learner only and is not stored.

## Key handling

The Gemini key was pasted into a chat. It is in `.env` only, which is excluded from `focusflow.zip` and from version control. Rotate it in Google AI Studio when convenient and put the new one in `.env`.

## Uploads (2026-12-12)

- Checked: stand-in tests with files made by code (`agents/tests/test_extract.py`, `server/tests/ingest.test.mjs`); PDFs of 12 and 30 MB uploaded through a running API and agents service and a 60 MB one refused, with a local stand-in for Gemini; one live run of 2 calls (`gemini-3.8-flash`) that read a two-page image-only PDF and noted it.
- Not checked: the Files API deletion against Google (only that the call is made); Hindi or Telugu legacy-font detection on real documents; a large real scan; the new upload screen in a browser.

## Accounts (2026-12-12)

- Password reset is missing: it is not built, and needs an email service.
- Google sign-in with an address first registered by password: Google's verified address is taken as proof of ownership, the password is removed and earlier sign-ins end (`server/tests/google.test.mjs`). The owner may prefer to ask for the password first.

## Edge cases (2026-12-12)

Named tests: `server/tests/edges.test.mjs` (real routes and a temporary MongoDB, the agents stood in for), `agents/tests/test_edges.py`, `client/tests/edges.test.js`, `tests/browser/google_button.py`.

Could not be reproduced here, and tested only against stand-ins or not at all:
- private, age-restricted and live videos, and a transcript blocked by YouTube (the library's error types are simulated);
- a real three-hour video, a real rotated photograph read by the model, a spent daily allowance from Google;
- a computer actually sleeping during a mock test, and two real browser tabs;
- two-column pages whose text is stored row by row across both columns: only column-by-column order is kept;
- Devanagari and Telugu line height at 200 per cent zoom: looked at later, see Languages below.

## Quotation of the day (2026-12-12)

`client/src/data/quotes.json` holds 42 quotations from 26 authors. Each was matched word for word (punctuation apart) on at least two online copies, listed in `verifiedBy`, at least one of them a text or edition rather than Wikiquote alone. Page numbers are not given; chapter or section is. The earlier Tagore, Newton, Einstein and Johnson (Life of Milton) lines are not in the file: they did not pass this check or were not submitted to it. No portraits have been supplied yet, so the drawing is shown. Checked in Chromium with stand-in images (`tests/browser/quote.py`); the change of portrait at midnight has not been watched.

Seen while testing: at 390 px the sign-in column moves about 30 px shortly after load (layout shift 0.07), apparently when the fonts arrive. The quotation panel is not the cause.

## Motion (2026-12-13)

`tests/browser/motion.py` (Chromium, processor slowed four times, 390 px and 1440 px, stand-in API) recorded six moments to `.claude/plan/motion/`. Long tasks of 50 to 66 ms were seen on the first screen load, on the ticket press (which loads the page), and in some runs on the card flip and test result; "how we work" and the rings and heat map had none. The runs vary. No animation was removed for slower devices: none of these tasks was shown to come from an animation. Nobody has watched the videos for smoothness, and no real phone was used. The optional hero canvas was not built. Added in this stage: the lamp lighting, "how we work" rising as it is reached, certainty rings, and counting marks on the result.

## Languages (2026-12-13)

One live call each in Hindi and Telugu through the notes route, on a short invented passage: every letter outside the quoted English, formulas and page marks was in the right script (304 Devanagari, 332 Telugu). Screenshots at 390 px and at a 640 px window (a 1280 px window at 200 per cent) showed no missing-glyph boxes and no sideways scroll. Three sentences of each are in `.claude/plan/LANG_SAMPLES.md` for the owner. Quality was not judged. Summaries, cards and questions in these languages were not generated live, and most screen text stays in English.

## Study rooms (2026-12-13)

`node scripts/rooms_check.mjs` passed against a local API: presence, one message, the shared timer, leaving, 8 messages in ten seconds from one connection, and 40 people in a room. Messages and the timer were added for this; the check is of the server, and the new controls have not been tried on screen. A message can be read by anyone who knows the room name; there is no reporting or blocking of messages.

## Hardening (2026-12-13)

- Limits: sign-in per address and per account; uploads and model routes per person and per address; 50 MB a file, 300 pages, 12 model calls an upload. File type is checked by content.
- Note text is fenced as data and no agent holds a tool (`agents/tests/test_injection.py`, a PDF that gives orders, stand-in model). That a real model ignores such orders is not proved by this.
- Added: data export (`GET /api/me/export`), request ids, versions in the health reply, an error screen, an offline line, a draft privacy notice (`#privacy`) for the owner to review.
- Accessibility: `tests/browser/a11y.py` found no serious or critical axe findings on landing, set-up, Today, session, test, heat map and settings in either theme (Chromium, 390 px, reduced motion). It is not a manual or screen-reader check. The Google button is drawn by Google and is under 44 px tall.
- Backups: `node scripts/backup.mjs --test` restored a local test database with matching counts. Uploaded files need their own copy.
- Bundle (measured 2026-12-22, `npm run build`; gzipped figures in units of 1024 bytes, as `npm run verify` counts them): first script 382 kB (116 kB gzipped, budget 125); formatted-text renderer 437 kB (127 kB gzipped), loaded only when needed; landing motion 124 kB (48 kB gzipped); style sheet 83 kB (16 kB gzipped, budget 24; measured 2026-12-24). Fonts use `font-display: swap`; the three Latin web fonts have metric-matched fallback faces.
- Secret scan of tracked files and history: no key, token, private key or password-bearing address. Two matches of the loose "assigned secret" pattern are fixtures in `server/tests/http.test.mjs`. `.env` is not tracked and never was.

## Polish pass (2026-12-13)

`tests/browser/polish.py`: 22 screens and states at 320, 390, 768 and 1280 px in both themes, stand-in data, reduced motion.
Found: a sideways scroll on the landing page at 320 px; page titles broken mid-word at 320 px; "Menu" cut off at 320 px; failed pages with no heading or retry; a retry link under 44 px; text moving as fonts arrived.
Fixed: all six. The check now also looks for broken title words and header controls off the page. No animation was running under reduced motion.
Still open: the Google button is 40 px tall (drawn by Google); evening colours do not apply to the landing and privacy pages, by design; only widths, not real phones, were tried; copy was not proofread line by line.

## Live run (2026-12-13)

First attempt: the upload job failed after a 429 from `gemini-3.8-flash`. Second attempt: 13 of 13 steps passed, with summary, topic tags and plan note answered by the fallback `gemini-3.5-flash-lite`.
The requests sent (38 in the second run) went past the cap of 30 attempts set for this work. The text in the test file asking the model to reveal its key was sent, but the output was removed with the account and was not inspected.

## Interface languages, links, rooms and the stubbed loop (2026-12-16)

- Interface text: 767 strings in English, Hindi and Telugu, including the study session, feedback, date picker, privacy draft and the messages the server and the agents send. `client/tests/lang.test.js` fails on a hard-coded string, a missing key, a lost placeholder or a lost quotation mark. Seen in Chromium at 390 px in the day theme, once in each language: no English sentence left, no sideways scroll. The wording has not been reviewed by a native speaker. Syllabus chapter names, your own material and the names of exams stay as they are.
- YouTube: the captions are read with the `youtube-transcript` package. No audio is fetched and no model listens. A link with captions, one without and one that could not be reached were tested with a stand-in for that package (`server/tests/edges.test.mjs`).
- Study rooms: two stand-in clients see each other, progress, a message, the timer and a departure (same file). The topic tree and the mind map are checked from fixtures (same file, and `client/tests/tree.test.js`).
- Progress map: with no answers it says that study sessions and mock tests fill it.
- The whole loop, `node scripts/stub_e2e.mjs`: upload, summary and cards, mock test, weak topics, timetable rebuilt, 14 of 14 steps. **Real:** sign-up, upload and file store, MongoDB, FSRS dates, marking, weak topics, both timetables, account deletion. **Stand-in:** the agents service (PDF text, summary, outline, cards, questions, topic tags, plan note). No model was called.
- Answers that stop at the model's output limit are now counted (`AgentCall.cut`, shown by `GET /api/allowance`). Tested with a stand-in under both frameworks; whether a real answer is cut off is UNVERIFIED.
- `scripts/smoke_live.mjs` was written for the owner. The automated checks run it only against a stand-in API (`server/tests/smoke.test.mjs`).
- Three server tests, the stubbed journey and the browser fixtures used the India time zone and failed after 21:00 there, when Today offers no tasks. They now use a zone where it is noon.

## Motion, five moments (2026-12-16)

Hero, ten-step story, day and evening, flashcards and the closing stamp are built and measured; none was switched off. Values, tiers, the table and what was not tried are in `docs/MOTION.md`. The look is unjudged. GSAP 3.15.1 was added under its own licence, which is not open source: see `docs/THIRD_PARTY.md`.

## When the agents do not answer (2026-12-16)

- A timeout, a 429 (other than Gemini's daily quota, which pauses the file), a 5xx or no connection now says that the agents did not answer and that the file is kept. "Try again" stays available, also for pasted text and links. Only a file that cannot be read, or holds too little text, is blamed.
- Each attempt is kept in `AgentCall.attempts`: seconds waited, outcome (HTTP status, "timeout", "no connection" or "error") and model. The last one is kept with the failed file (`Deck.failure.last`) and shown under it.
- Tested with stand-ins (`agents/tests/test_retry.py`, `server/tests/agentcall.test.mjs`, `server/tests/edges.test.mjs`, `server/tests/smoke.test.mjs`, `client/tests/session.test.js`). No live failure was produced. The new Hindi and Telugu wording has not been reviewed by a native speaker.

## Topic tags made locally (2026-12-17)

- Cards are filed under syllabus units by sentence vectors on the agents' machine; Gemini is asked only about the cards that are not clear. How it works and the table of results are in `docs/BACKEND.md`.
- On 84 held-out code-made English cards: 65% filed and right, 7% filed and wrong, 27% sent to the fallback, 42 ms a file. Seven of the eight files still needed a call. Hindi and Telugu go mostly to the fallback and are UNVERIFIED.
- Tested with stand-ins (`agents/tests/test_tagger.py`, `agents/tests/test_retry.py`, `server/tests/agentcall.test.mjs`). `/tag` was also run with the real local model and no reachable Gemini: the local tags were kept. No live Gemini call was made, so the fallback's own tags were not checked.

## Two models, two daily quotas (2026-12-17)

- The default main model is now `gemini-3.5-flash-lite` and the fallback `gemini-3.8-flash`. A value in `.env` still wins. If `.env` names `gemini-3.8-flash` as the main model and no fallback, the fallback is `gemini-3.5-flash-lite`, so there are always two quotas.
- Found in the stored attempts of 17 December: the retry loop did stop at a per-day 429, but CrewAI asked again, so each job spent three attempts. A failed job now makes no further call; on repeated 503s this is 5 calls instead of 15.
- A per-day 429 moves the work to the second model, and the first is not asked again before midnight Pacific time (the agents service remembers this until it restarts). A file pauses only when both are used up.
- Tested with stand-ins (`agents/tests/test_retry.py`, `server/tests/agentcall.test.mjs`, `server/tests/edges.test.mjs`). No live call was made; how well the new main model writes cards is UNVERIFIED. The Hindi and Telugu wording is unreviewed.

## Independent groups in a long file (2026-12-17)

- The stored job for `fielding_dissertation.pdf` (29 November) holds no attempts and no text, so why it failed is unknown. No timeout is on record for any file, so group size and the per-call limit (90 s) were not changed. Attempts and group sizes are now both recorded.
- Each group of a file is written on its own. A failure no longer stops the later groups, and Materials shows "n of m groups done" with each failed group's pages and reason.
- Found while testing: a call that timed out was recorded as "error", because the Gemini SDK now uses httpx2. It is recorded as "timeout" again. A call that takes longer than 90 s is not repeated by itself; "Try again" writes that group alone.
- Tested with stand-ins: a 300-page file in seven groups with a timeout, 429, 503 and a lost connection (`server/tests/ingest.test.mjs`); model answers after 80 s and 120 s, with times divided by 40 (`agents/tests/test_retry.py`). The new Hindi and Telugu wording is unreviewed.

## Added on 20 December 2026 (fix plan, stage 1)

Built, and how each was checked:

- Group size and cards per call are settings (`GROUP_CHARS`, 40,000 characters; `CARDS_PER_CALL`, 8). Chosen from `.claude/plan/DOC_MEASURE.md`, made by `node scripts/measure_docs.mjs` with the local reading engine only. Server unit test of the defaults and the call limit.
- A file that was being read when the API stopped goes on from its first unfinished group at the next start (`requeueRunning`). Server test with stand-in agents: the call for group 3 never answers, the process is treated as gone, and only groups 3 to 5 and the check are asked after the restart.
- File states: Ready, Ready with gaps, Needs attention, Paused (with the time of the next try). A file with no page read is never shown as Ready. The line of a file in progress changes every ten seconds. Client unit tests (`session.test.js`); not seen in a browser.
- Ready with gaps lists the pages not read and shows the cost in model calls before the learner confirms (`GET /api/decks/:id/gaps`). Server tests: 401 without a session, 404 for another person's file.
- The same file again (the same bytes) shows the earlier results and makes no call. Server test. `scripts/merge_duplicates.mjs` lists existing duplicates (dry run by default).
- Four screen faults: "Everything fits" with no topics, the upload buttons staying disabled after a stage the screen did not know, a count in `{sureMisses}` that was not pluralised, and `lenis` in the licence list.
- `scripts/smoke_live.mjs --file <path>` (repeatable) prints one table per file and checks its own log for a key.

Not verified: no live model call was made, so the group size, the time limits and the new smoke script have not met the real model. The screen changes were not opened in a browser.

## Landing page: the road to exam day (2026-12-24)

- Built: a page the visitor scrolls along a road, past four steps, to the account card, with the same sign-in, sign-up and Google calls as before; a short opening, once in a browser session; and one example physics question in a dialog, which records and sends nothing. The numbers are in `docs/MOTION.md`. The look is unjudged until the owner has seen it.
- It replaces the ticket hero, the strip, the quotation panel and the ten-step story. `Quote.jsx`, `Story.jsx`, their data, styles and unit tests, and the package `gsap`, are still in the repository but nothing shows them. `story.js` still supplies the ten steps for browsers without scripts. The page has no day and evening toggle, because its colours do not change.
- Checked with a stand-in API in Chromium by `tests/browser/landing_road.py`: the opening plays once; reduced motion never requests the motion file; the captions, the counter and the card come at their places; the question by pointer and by keyboard, with focus trapped and returned; axe finds nothing at three scroll positions, in the question and in the verdict; no sideways scroll at 320, 390 and 1280 px in English, Hindi and Telugu.
- Also pass: `a11y.py`, `google_button.py`, `theme.py`, `transitions.py`, `polish.py`, `render_screens.py`, and `motion.py` in Chromium and WebKit. `quote.py` fails, because the quotation panel it opens is no longer on the page. `studyplan.py` opens the page and then fails on the signed-in Today screen, as it did before this change.
- The words, the fade and the colours follow the revised prototype. The giant words are laid out 1.3 screens wide but seen at about 0.61 of that, so they do not reach the full width of the screen. The amber progress bar at the right edge is faint against the amber ground.
- Not checked: a real phone, a screen reader, Firefox, or a real sign-in from the new card.
- A signed-out visitor is always shown English, because the language comes from the signed-in profile. The Hindi and Telugu landing text is therefore not reachable in the app yet; the test puts it in.
- New Hindi and Telugu text, UNVERIFIED and awaiting review by a native speaker:

| English | Hindi | Telugu |
|---|---|---|
| Every session starts with a question. You choose an answer before you see anything. | हर सत्र एक प्रश्न से शुरू होता है। कुछ भी देखने से पहले आप उत्तर चुनते हैं। | ప్రతి సెషన్ ఒక ప్రశ్నతో మొదలవుతుంది. ఏదైనా చూసే ముందు మీరు సమాధానాన్ని ఎంచుకుంటారు. |
| Guessing, fairly sure or certain. FocusFlow uses this to decide what you revise first. | अनुमान, काफ़ी हद तक निश्चित या निश्चित। FocusFlow इसी से तय करता है कि आप पहले क्या दोहराएँ। | ఊహ, కొంత నమ్మకం లేదా ఖచ్చితం. మీరు ముందుగా ఏది పునశ్చరణ చేయాలో FocusFlow దీని ఆధారంగా నిర్ణయిస్తుంది. |
| The reason comes after your answer, and your next review is planned around it. | कारण आपके उत्तर के बाद आता है, और अगला दोहराव उसी के अनुसार तय होता है। | మీ సమాధానం తర్వాత కారణం వస్తుంది, తదుపరి పునశ్చరణ దాని ప్రకారం ప్రణాళిక చేయబడుతుంది. |
| Planned to your exam day. | आपकी परीक्षा के दिन तक की योजना। | మీ పరీక్ష రోజు వరకు ప్రణాళిక. |
| Add your exam date. Each day’s tasks are planned backwards from it, and each task says why it is there. | अपनी परीक्षा की तारीख़ जोड़ें। हर दिन के कार्य उसी तारीख़ से पीछे की ओर तय होते हैं, और हर कार्य बताता है कि वह क्यों है। | మీ పరీక్ష తేదీని జోడించండి. ప్రతి రోజు పనులు ఆ తేదీ నుండి వెనక్కి ప్రణాళిక చేయబడతాయి, ప్రతి పని అది ఎందుకు ఉందో చెబుతుంది. |
| Sure? | निश्चित? | నమ్మకమా? |
| Why | क्यों | ఎందుకు |
| first | पहले | ముందు |
| say how sure | कितने निश्चित | ఎంత నమ్మకం |
| then learn | फिर जानें | తర్వాత తెలుసుకోండి |
| planned to it | उसी तक की योजना | అంతవరకు ప్రణాళిక |
| Zero | शून्य | సున్నా |
| 9.8 m/s² downward | 9.8 m/s² नीचे की ओर | 9.8 m/s² కిందికి |
| 9.8 m/s² upward | 9.8 m/s² ऊपर की ओर | 9.8 m/s² పైకి |
| Its maximum value | उसका अधिकतम मान | దాని గరిష్ఠ విలువ |
| You were guessing, and the answer was B. | आपने अनुमान लगाया था, और उत्तर B था। | మీరు ఊహించారు, సమాధానం B. |
| You were guessing, and you were right. | आपने अनुमान लगाया था, और आप सही थे। | మీరు ఊహించారు, మీ సమాధానం సరైనది. |
| You were fairly sure, and the answer was B. | आप काफ़ी हद तक निश्चित थे, और उत्तर B था। | మీకు కొంత నమ్మకం ఉంది, సమాధానం B. |
| You were fairly sure, and you were right. | आप काफ़ी हद तक निश्चित थे, और आप सही थे। | మీకు కొంత నమ్మకం ఉంది, మీ సమాధానం సరైనది. |
| You were certain, and the answer was B. | आप निश्चित थे, और उत्तर B था। | మీరు ఖచ్చితంగా ఉన్నారు, సమాధానం B. |
| You were certain, and you were right. | आप निश्चित थे, और आप सही थे। | మీరు ఖచ్చితంగా ఉన్నారు, మీ సమాధానం సరైనది. |
| Example question | उदाहरण प्रश्न | ఉదాహరణ ప్రశ్న |
| A ball is thrown straight up. At its highest point, what is its acceleration? | एक गेंद सीधे ऊपर फेंकी जाती है। अपने उच्चतम बिंदु पर उसका त्वरण कितना है? | ఒక బంతిని నిలువుగా పైకి విసిరారు. దాని అత్యున్నత బిందువు వద్ద త్వరణం ఎంత? |
| Choose one answer, then say how sure you are. No account is needed. | एक उत्तर चुनें, फिर बताएँ कि आप कितने निश्चित हैं। खाते की आवश्यकता नहीं है। | ఒక సమాధానాన్ని ఎంచుకోండి, తర్వాత మీకు ఎంత నమ్మకం ఉందో చెప్పండి. ఖాతా అవసరం లేదు. |
| Correct. | सही। | సరైనది. |
| Not quite. | पूरी तरह सही नहीं। | పూర్తిగా సరికాదు. |
| Why B is right. Gravity acts throughout the flight, so the acceleration stays 9.8 m/s² downward even when the speed is zero. | B सही क्यों है: गुरुत्वाकर्षण पूरी उड़ान के दौरान काम करता है, इसलिए चाल शून्य होने पर भी त्वरण 9.8 m/s² नीचे की ओर ही रहता है। | B ఎందుకు సరైనది: బంతి గాలిలో ఉన్నంతసేపూ గురుత్వాకర్షణ పనిచేస్తుంది, కాబట్టి వేగం సున్నా అయినప్పుడు కూడా త్వరణం 9.8 m/s² కిందికే ఉంటుంది. |
| A common mistake is to think that zero speed means zero acceleration. | एक आम ग़लती यह सोचना है कि शून्य चाल का अर्थ शून्य त्वरण है। | వేగం సున్నా అంటే త్వరణం కూడా సున్నా అనుకోవడం సాధారణ పొరపాటు. |
| Do this with your own notes | अपने नोट्स के साथ यह करें | మీ స్వంత నోట్స్‌తో ఇలా చేయండి |
| This is an example question. In FocusFlow, your questions come from your own notes. | यह एक उदाहरण प्रश्न है। FocusFlow में आपके प्रश्न आपके अपने नोट्स से बनते हैं। | ఇది ఉదాహరణ ప్రశ్న. FocusFlowలో మీ ప్రశ్నలు మీ స్వంత నోట్స్ నుండి వస్తాయి. |
| Main | मुख्य | ప్రధానం |
| Scroll to travel to your exam day. | अपनी परीक्षा के दिन तक जाने के लिए स्क्रॉल करें। | మీ పరీక్ష రోజు వరకు వెళ్లడానికి స్క్రోల్ చేయండి. |
| Scroll down | नीचे स्क्रॉल करें | కిందికి స్క్రోల్ చేయండి |
| Try one question | एक प्रश्न आज़माएँ | ఒక ప్రశ్న ప్రయత్నించండి |
| days to your exam | दिन आपकी परीक्षा में | రోజులు మీ పరీక్షకు |
| Step {n} | चरण {n} | దశ {n} |
| Create your account. | अपना खाता बनाएँ। | మీ ఖాతాను సృష్టించండి. |
| Add your own notes and your exam date. FocusFlow plans each day from there. | अपने नोट्स और परीक्षा की तारीख़ जोड़ें। FocusFlow उसी से हर दिन की योजना बनाता है। | మీ స్వంత నోట్స్, పరీక్ష తేదీని జోడించండి. FocusFlow అక్కడి నుండి ప్రతి రోజును ప్రణాళిక చేస్తుంది. |
| Already have an account? Sign in | पहले से खाता है? साइन इन करें | ఇప్పటికే ఖాతా ఉందా? సైన్ ఇన్ చేయండి |
| FocusFlow account | FocusFlow खाता | FocusFlow ఖాతా |

## The signed-in frame (2026-12-24)

- New mark ("Lane F"), a top bar from 761 px, a tab bar below that, the menu, and the evening colours of `design/concept.html`. The evening attribute stays `html[data-theme="evening"]`; `design/RULES.md` calls it `data-th=eve`.
- The road shows the days travelled from the start of the first plan to the exam. The plan is made again from today each day, so its start is now kept on the account (`planStart`) and read from `GET /api/me`. An account from before this field starts from the plan it holds, which may be later than its true first day. Without a start or an exam date the road and the day count are hidden.
- No screen has a hero yet. The darkened bands, stars and moon are written for `.page .hero` and have not been seen on a real screen.
- Checked with a stand-in API in Chromium by `tests/browser/shell.py`: 12 screens at 390 and 1280 px in both themes, 12 widths from 320 to 1440 px in three languages, the road's length, the keyboard order, focus rings and the menu. Not tried: a real phone (so the safe-area padding is untested), WebKit, a screen reader.
- The Hindi and Telugu wording of the new strings has not been reviewed by a native speaker.

## A file of which no page could be read (2026-12-27)

- The cause, the measurements and the fix are in `docs/security-files.md`. Checked with the local reader on the file itself and with stand-in agents; not tested live: no model was called.
- New Hindi and Telugu text, UNVERIFIED and awaiting review by a native speaker:

| English | Hindi | Telugu |
|---|---|---|
| That file could not be read: its pictures are too large. Save it with smaller pictures and upload it again. | वह फ़ाइल पढ़ी नहीं जा सकी: उसके चित्र बहुत बड़े हैं। उसे छोटे चित्रों के साथ सहेजें और फिर अपलोड करें। | ఆ ఫైల్‌ను చదవడం సాధ్యం కాలేదు: అందులోని చిత్రాలు చాలా పెద్దవి. చిన్న చిత్రాలతో సేవ్ చేసి మళ్లీ అప్‌లోడ్ చేయండి. |
| That file could not be read: its pages need too much memory. Save it with fewer or smaller pictures and upload it again. | वह फ़ाइल पढ़ी नहीं जा सकी: उसके पृष्ठों को बहुत अधिक मेमोरी चाहिए। उसे कम या छोटे चित्रों के साथ सहेजें और फिर अपलोड करें। | ఆ ఫైల్‌ను చదవడం సాధ్యం కాలేదు: దాని పేజీలకు చాలా ఎక్కువ మెమరీ అవసరం. తక్కువ లేదా చిన్న చిత్రాలతో సేవ్ చేసి మళ్లీ అప్‌లోడ్ చేయండి. |
| That file could not be read: its pages take too long to read. Split it, then upload the parts. | वह फ़ाइल पढ़ी नहीं जा सकी: उसके पृष्ठ पढ़ने में बहुत अधिक समय लगता है। उसे बाँटें, फिर भाग अपलोड करें। | ఆ ఫైల్‌ను చదవడం సాధ్యం కాలేదు: దాని పేజీలను చదవడానికి చాలా ఎక్కువ సమయం పడుతోంది. దాన్ని విభజించి, భాగాలను అప్‌లోడ్ చేయండి. |
