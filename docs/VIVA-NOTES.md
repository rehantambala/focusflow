# Viva notes

Written on 25 December 2026 from the code at commit `830b6e5` (main). Line numbers refer to that commit. The rows about the four agents were brought up to date on 1 January 2027 and name functions instead of lines. "Not found" means that a search of the repository did not show it.

Model names are left out on purpose, by project rule. "Main model" is the one in `FOCUSFLOW_MODEL` and "fallback model" the one in `FOCUSFLOW_FALLBACK_MODEL`; the defaults used when they are unset are at `agents/retry.py:34`. The value in `.env` was not read.

## 1. What the product does

FocusFlow is a study coach for Indian exams (GATE, JEE, NEET and university semesters). A student signs in, sets an exam date and uploads notes or a YouTube link; the system reads the text and writes a summary, a topic tree, flashcards and practice questions, each pointing back to its page where the quotation could be confirmed. The student reviews cards on dates set by a spaced-repetition algorithm, says how sure they are of each answer, takes mock tests marked by the rule of their exam, and keeps wrong answers in a notebook until they are answered rightly twice in a row. A timetable is worked back from the exam date and made again as results arrive. Students can also share a study room with a timer, progress counts and short messages. Explanations can be asked for in English, Hindi or Telugu. A language model writes and transcribes text; plain code does the marking, scheduling, planning and choice of questions.

## 2. Data flow from upload to question

The browser sends the file to `POST /api/upload` (`server/index.js:779`). The API checks it, answers 202 and goes on in the background. The steps are a LangGraph graph with checkpoints in MongoDB (`server/intake/pipeline.js:7`): extract, group, summarise_quiz (once for each group), check, tag, save. LangGraph orders the steps; it is not itself an agent.

| Step | Who does it | Input | Output | Model | File |
|---|---|---|---|---|---|
| 1. Accept | Code | File, link or pasted text | A `Deck` with status `stored`; the file on disk or in S3 | None | `server/index.js:779`, `server/intake/ingest.js` (`checkFile`) |
| 2a. Read a file | Code, in a child process | The file's bytes | Pages of text, each with its route: `local`, `layout`, `ocr`, `weak` or `failed` | No language model; a local OCR engine | `POST /extract`, `agents/service.py:393`; `agents/extract.py`; `agents/cascade.py` |
| 2b. Read a link | Code | A YouTube address | The transcript, cut into parts | None | `server/index.js:808` |
| 2c. Read text, Markdown or pasted notes | Code | Plain text | Parts of about 3,000 characters | None | `server/index.js:772`, `partsOf` in `server/intake/ingest.js` |
| 3. Read weak pages | One direct model call; no agent framework | At most 15 pages of a PDF, or one picture | Text of each page | Main, then fallback | `POST /read-pages`, `agents/service.py:413`; asked from `server/index.js:540` |
| 4. Group | Code | The pages | Groups of at most 40,000 characters by default | None | `chunkPages` and `groupChunks` in `server/intake/ingest.js` |
| 5. Write | CrewAI: one sequential crew of two agents, the Summariser and then the Quiz agent; one call each | One group, the language, the exam, 8 cards and 4 questions by default; the Quiz agent also gets the Summariser's key points | JSON: summary, outline, tree and prequestions; then cards and questions | Main, then fallback | `POST /summarise`, `crew_run` in `agents/service.py`; `POST /quiz` for the quiz alone |
| 6. Check the keys | One call through `GeminiClient`, the AutoGen-style client; no agent | All the new questions without their answers | The questions whose key was reached again, and the counts in `solver` | Main, then fallback | `POST /check`, `second_check` in `agents/service.py:208` |
| 7. File under topics | A local sentence-vector model, then one call through `GeminiClient` for the unsure cards | Cards, and the units of the syllabus | A `topicId` for each card, or none | Local first; main, then fallback | `POST /tag`, `agents/service.py:549`; `agents/tagger.py` |
| 8. Save | Code | All of the above | The `Deck` with status `ready` | None | `settle` and `save` in `server/index.js:621`, `:685` |
| 9. Show a question | Code | The stored questions | A practice session, or a mock test | None | `GET /api/session`, `server/index.js:972`; `client/src/screens/Test.jsx:20` |

Points worth knowing:

- The Summariser and the Quiz agent are two CrewAI agents and two calls. If the quiz fails, the summary is kept and only the quiz is asked for again.
- Every model reply is rebuilt field by field in `agents/safety.py` (`clean_summary` and `clean_quiz`) before the API sees it.
- `withSources` (`server/study/evidence.js`) checks each quotation against the page. Items with a confirmed quotation are kept and the others dropped; if none can be confirmed, all are kept and marked `unverified`.
- If the estimate is more than 22 model calls, the job stops and asks for a choice of chapters (`server/index.js:644`, `server/intake/ingest.js:7`).
- `POST /digest` (`agents/service.py:468`) exists, but no caller was found in `server/`.

## 3. Where a model is called, and what code decides

### Model calls

| Agents route | Purpose | Framework | Called from | Output cap (tokens) |
|---|---|---|---|---|
| `/read-pages` | Transcribe pages that could not be read locally | Google SDK directly | `server/index.js:552` | 32,768 |
| `/summarise` | Notes, then cards and questions: two calls | CrewAI, two agents in sequence | `studyFile` in `server/index.js` | 8,192 and 12,288 |
| `/quiz` | Cards and questions alone, when the summary is already kept | CrewAI, one agent | `studyFile` in `server/index.js` | 12,288 |
| `/check` | Answer the new questions without seeing the keys | `GeminiClient` | `server/index.js:681` | 8,192 |
| `/tag` | File the cards the local tagger is unsure of | `GeminiClient` | `server/index.js:313`, `:899` | 6,144 |
| `/explain-plan` | The Analyst names up to 5 weak topics and the Planner orders them over 7 days, as JSON; after a mock test with a weak topic and by request: two calls | AutoGen `RoundRobinGroupChat`, agents "Analyst" and "Planner" | `POST /api/plan/explain` in `server/index.js` | 2,048 a turn |
| `/digest` | Notes on parts of a long file | `GeminiClient` | Not found | 16,384 |

The caps are in `agents/schemas.py:4`. All of these pass through `agents/retry.py`: at most four attempts on the main model, then one on the fallback (`:29`). At start-up the service also asks Gemini once whether the key and model are accepted; that request writes no text (`agents/gemini.py:53`).

### Decisions made by plain code

| Decision | How | File |
|---|---|---|
| Marking | An exact match of option, set of options or number range; marks added in thirds to avoid rounding errors | `server/study/exams.js:99`, `:116`, `:133` |
| When a card returns | FSRS through `ts-fsrs`, target retention 0.90, rising in a straight line to 0.95 over the last 30 days; never later than the day before the exam | `server/study/fsrs.js:11`, `server/index.js:942` |
| Confident errors | A card failed at certainty 2 or 3 is also seen again in seven days | `server/index.js:960` |
| Weak topics | Accuracy weighted by a 14-day half-life; weak means at least 3 answers and below 0.6 | `server/study/analyst.js:2` |
| The timetable | Hours needed for each topic from mastery and weight, least known first | `server/study/planner.js:44` |
| A change to one day | Complete, defer, shorten or skip | `server/study/planday.js` |
| The notebook | Back on the next study day; three study days after one right answer; cleared after two in a row | `server/study/mistakes.js:5`, `:7`, `:20` |
| Choice of a session | Size from the minutes chosen, topics in turn, questions seen longest ago first | `server/index.js:972`, `server/study/order.js` |
| Choice of a mock test | The first 10 questions, not hidden, of the ready uploads, chosen in the browser | `client/src/screens/Test.jsx:20` |
| Hiding a faulty question | Two reports by the same student | `server/index.js:120`, `:1061` |

After a mock test the plan is made in code first. The note is added if the call succeeds, and the plan is saved either way (`server/index.js:1203`, `:358`).

## 4. Marking constants

### Exam rules

| Rule | Right | Wrong | Blank | Other constants | Where |
|---|---|---|---|---|---|
| JEE Main | +4 | -1 for single choice and numerical | 0 | 75 questions, 300 marks, 180 minutes; marked verified | `server/study/exams.js:20` to `:22`, rule at `:51` |
| GATE | 1 or 2, from the question; 1 if it has no value | Single choice: -1/3 or -2/3. Multiple select and numerical: 0 | 0 | 65 questions, 100 marks, 180 minutes; marked verified | `:27` to `:30`, rule at `:63` to `:67` |
| NEET | +4 | -1 | 0 | 180 questions, 720 marks, 180 minutes; 2026 pattern, provisional, not verified for 2027 | `:34` to `:36`, rule at `:57` to `:61` |
| JEE Advanced | Not published | Not published | Not found | A profile with empty values; no rule uses it | `:40` |
| University semester, Other | Certainty marks | Certainty marks | 0 | No exam profile | `:46`, choice of rule at `:72` |

No partial credit is given for multiple select (`:101` to `:104`). In JEE Main and NEET a type of question the paper does not set is marked like single choice (`:43`).

A limit to admit: generated questions carry no `marks` field (`agents/safety.py:145`, `:230`), so under GATE each is worth 1 mark and a wrong single choice costs 1/3. The 2-mark rule exists and is tested, but uploads do not at present produce a question that uses it.

### Certainty marks

| Level | Label | Right | Wrong |
|---|---|---|---|
| 1 | Guessing | 1 | 0 |
| 2 | Fairly sure | 2 | -2 |
| 3 | Certain | 3 | -6 |
| 0 | Not stated | 0 | 0 |

Server: `server/study/exams.js:49`, and `:121` for level 0. Browser copy, for display: `client/src/lib/session.js:8`; labels at `:3`. The two copies are separate and must be changed together.

## 5. How answer keys are checked

The two fields named in the question do different things. Only `solver` concerns answer keys.

- **`solver`** (`server/index.js:88`) holds `{ checked, dropped }`. After the questions are written, `second_check` (`agents/service.py:208`) sends them to the model again with the options and the quotation, but without the key or the explanation. `agrees` (`agents/safety.py:169`) compares the reply with the key: the same option, the same set of options, or a number inside the range. A question that is answered differently, or not answered, is removed. `checked` is the number asked and `dropped` the number removed; Materials shows the second (`client/src/screens/Materials.jsx:45`).
- **`agreed`** has nothing to do with keys. It records that the student accepted the cost of having the model read every page (`server/index.js:640`, `:847`).

What happens on failure: if the model call fails inside the check, all questions are kept and `solver` is `{ checked: 0, dropped: 0 }` (`agents/service.py:226`); that empty result is stored, so the check is not made again for the same questions (`server/index.js:680`, `:682`). If the request itself fails, the questions are kept and no `solver` is stored (`server/index.js:681`). The student is not told in either case; no message for it was found.

Limits: the checker is the same configured model as the writer, so both can make the same mistake. Agreement is not proof of correctness, and no check by a person was found. Before this step, `question_key` (`agents/safety.py:145`) refuses questions with a bad shape: not four different options, an index out of range, or a number range the wrong way round.

## 6. The quota for each user

- **Limit:** 60 completed model calls a day, and 180 attempts including failures (three times the first). Settings: `AGENTS_DAILY_CALLS` and `AGENTS_DAILY_ATTEMPTS` (`server/index.js:228`).
- **Counting:** `allowance()` (`:234`) adds the `calls` in the account's `AgentCall` records since midnight in the student's own time zone. Stored answers used again count as nothing.
- **Enforcement:** in the API, inside `agents()` at `:255`, the one function that sends work to the agents service. The browser only shows the number, from `GET /api/allowance` (`:932`).
- **When it is spent:** the call is refused. An upload pauses and starts again after the reset (`:706`, `:730`).
- **Not counted:** reading a file locally (`/extract`), and tagging that uses only the local model.
- **Other limits:** 22 calls for one upload (`server/intake/ingest.js:7`), 15 uploads an hour (`:56`), two files at once (`:60`), and two model jobs at once for everyone (`agents/service.py:42`).
- **Known weaknesses:** calls are counted when they finish, so parallel requests can pass the limit; and deleting the account removes the records, so registering again gives a new allowance. Both were confirmed in `docs/security-audit.md` (S-02). No daily limit for all users together is set by default.

## 7. Routes

All are in `server/index.js`.

- **Session** means `auth` (`:174`): a valid `ff_session` cookie or bearer token whose version matches the account. A change made with the cookie also needs the `x-requested-with` header.
- **Guard** means `auth` and then at most 900 requests in 15 minutes for each account (`:185`).
- In "Whose data", "own" means that the database query includes the id from the session.

| Method | Route | Auth check | Whose data | Further limit | Line |
|---|---|---|---|---|---|
| GET | `/api/health` | None | No personal data; detail only with the agents token, or from the machine itself in development | None further | `:64` |
| POST | `/api/auth/register` | None | Creates an account | 20 an hour per address | `:379` |
| POST | `/api/auth/login` | None | Password checked | 100 failures in 15 minutes per address; 8 failures in 15 minutes per address and account; 150 an hour per account | `:386` |
| POST | `/api/auth/google` | None | Google token checked: signature, audience and verified address | 100 failures in 15 minutes per address | `:392` |
| POST | `/api/auth/logout` | Session | Own | None further | `:401` |
| GET | `/api/me` | Guard | Own | None further | `:403` |
| PATCH | `/api/me` | Guard | Own | None further | `:404` |
| PATCH | `/api/me/preferences` | Guard | Own | None further | `:421` |
| GET | `/api/me/week` | Guard | Own | None further | `:429` |
| GET | `/api/me/export` | Guard | Own | 10 an hour | `:443` |
| DELETE | `/api/me` | Guard | Own; also needs the password, or a sign-in within ten minutes | 8 failures an hour | `:448` |
| POST | `/api/upload` | Guard | Creates own deck | 120 an hour per address; 15 an hour | `:779` |
| POST | `/api/decks/:id/retry` | Guard | Own deck | 120 an hour per address; 15 an hour | `:815` |
| POST | `/api/decks/:id/process` | Guard | Own deck | 120 an hour per address; 15 an hour | `:831` |
| POST | `/api/decks/:id/every` | Guard | Own deck | 120 an hour per address; 15 an hour | `:842` |
| DELETE | `/api/decks/:id` | Guard | Own deck | None further | `:885` |
| POST | `/api/decks/:id/refile` | Guard | Own deck | None further | `:912` |
| GET | `/api/decks/:id/gaps` | Guard | Own deck | None further | `:920` |
| GET | `/api/decks/:id/calls` | Guard | Own deck | None further | `:923` |
| GET | `/api/decks/:id/steps` | Guard | Own deck | None further | `:926` |
| GET | `/api/decks` | Guard | Own | None further | `:928` |
| GET | `/api/allowance` | Guard | Own | None further | `:932` |
| GET | `/api/today` | Guard | Own | None further | `:936` |
| POST | `/api/review` | Guard | Own deck and card | None further | `:942` |
| GET | `/api/decks/:id/pages/:n` | Guard | Own deck | None further | `:966` |
| GET | `/api/session` | Guard | Own | None further | `:972` |
| POST | `/api/results` | Guard | Own | None further | `:1002` |
| POST | `/api/answers` | Guard | Own deck | None further | `:1010` |
| POST | `/api/reflections` | Guard | Own | 20 an hour, shared by three routes | `:1021` |
| POST | `/api/me/look-back` | Guard | Own | 20 an hour, shared by three routes | `:1025` |
| POST | `/api/me/step` | Guard | Own | 20 an hour, shared by three routes | `:1028` |
| GET | `/api/progress` | Guard | Own | None further | `:1030` |
| GET | `/api/progress/sessions` | Guard | Own | None further | `:1037` |
| GET | `/api/progress/exam` | Guard | Own | None further | `:1047` |
| GET | `/api/confidence` | Guard | Own | None further | `:1052` |
| POST | `/api/report` | Guard | Own deck | 30 an hour | `:1053` |
| POST | `/api/mistakes` | Guard | Own deck and entry | None further | `:1097` |
| GET | `/api/mistakes` | Guard | Own | None further | `:1109` |
| POST | `/api/mistakes/:id/attempt` | Guard | Own entry | None further | `:1115` |
| GET | `/api/mistakes/topics` | Guard | Own | None further | `:1125` |
| GET | `/api/calibration` | Guard | Own | None further | `:1127` |
| GET | `/api/plan` | Guard | Own | None further | `:1128` |
| GET | `/api/analysis` | Guard | Own | None further | `:1130` |
| POST | `/api/plan/rebuild` | Guard | Own | 30 an hour | `:1142` |
| GET | `/api/plan/settings` | Guard | Own | None further | `:1160` |
| PUT | `/api/plan/ratings` | Guard | Own | None further | `:1163` |
| GET | `/api/syllabus/:id` | Guard | Public syllabus; id from a fixed list | None further | `:1165` |
| GET | `/api/plan/feasibility` | Guard | Own | None further | `:1167` |
| POST | `/api/plan/explain` | Guard | Own | 120 an hour per address; 10 an hour | `:1171` |
| PATCH | `/api/plan/day` | Guard | Own | None further | `:1185` |
| POST | `/api/test/submit` | Guard | Own | 120 an hour per address; 12 an hour | `:1191` |
| POST | `/api/rooms` | Guard | New room; returns a ticket for the caller | 10 an hour; 100 an hour per address | `:1223` |
| POST | `/api/rooms/join` | Guard | The room code is the key; ticket for the caller | 20 in 15 minutes; 200 per address | `:1227` |

Total: 53 routes. The agents service has its own routes, each needing `x-agents-token` when `AGENTS_TOKEN` is set (`agents/service.py:103`); only its `/health` answers without it, and then gives no detail.

## 8. Socket.io events

A connection needs the sign-in cookie or a token (`server/index.js:1252`), and a browser must come from an allowed origin (`:29`). Each connection joins a private channel named after its user id.

| Event | Direction | Content | Check and effect | Line |
|---|---|---|---|---|
| `room:join` | Browser to server | A ticket from `POST /api/rooms` or `/api/rooms/join` | The ticket lasts 60 seconds and is tied to one user and room; at most 40 connections in a room and 2 rooms for each connection | `:1256` |
| `room:leave` | Browser to server | Room code | Removes the connection from the room | `:1263` |
| `room:progress` | Browser to server | Room code, `{ done, total }` | Members only; each number from 0 to 1,000 | `:1264` |
| `room:message` | Both | Room code and text; sent on as `{ room, k, name, text }` | Members only; 200 characters; not stored | `:1267` |
| `room:timer` | Browser to server | Room code, minutes from 0 to 90 | Members only; 0 stops it | `:1270` |
| `room:state` | Server to room | Room, name, members and seconds left | Sent after every change; no answers or scores | `:1245` |
| `room:limit` | Server to browser | None | More than 8 messages or timer changes in 10 seconds | `:1248` |
| `room:refused` | Server to browser | None | The ticket was not accepted | `:1256` |
| `job` | Server to one user | An upload's id and stage, or `{ kind: "plan" }` while the note is retried | Goes only to the owner's channel | `:501`, `:1204` |

The library's own `connection`, `disconnecting` and `disconnect` events are also handled. Rooms live in memory and end when the API restarts (`:1241`). The browser side is `client/src/lib/rooms.js`.

## 9. Test counts from the last verify

From `docs/TEST_REPORT.md`, run on 24 December 2026 (UTC) at commit `fed83df` with uncommitted changes. 9 of 9 checks passed, and no real model was called.

| Check | Result |
|---|---|
| Server tests | 342 passed, 0 failed, 0 skipped |
| Client tests | 139 passed, 0 failed, 0 skipped |
| Agents tests | 161 run, passed |
| Journey with stand-in agents | 40 steps passed |
| Accessibility (axe, two themes) | 34 of 34 screens without serious or critical findings |
| Server lint, client lint, client build, bundle budget | Passed |

The report names an earlier commit than the present one, and the suite was not run again for these notes. Run `npm run verify` before the viva if a current figure is needed.

## 10. In the brief but not built

The original brief was not found in the repository. `docs/GOALS.md` calls itself "the brief, one row per item", so it is used here.

| Item | What the search found |
|---|---|
| Flutter app: offline flashcards and daily nudges (F10) | **Not built.** No Dart file and no Flutter folder. `docs/GOALS.md:28` says deferred by the owner; `docs/STATUS.md` says "Not built" |
| Offline use in the browser | **Not found.** No service worker or web app manifest |
| Email reminders | **Not built.** A switch and a time are saved (`server/index.js:81`), and Settings says "Reminders are not sent yet." (`client/src/screens/Settings.jsx:38`). No mail library or sending code was found. Email reminders are not a row in `docs/GOALS.md`; the nearest is "daily nudges" |
| AutoGen | **Built.** `/explain-plan` runs a real AutoGen conversation of two agents, one turn each (`agents/service.py`), and `GeminiClient` implements its client class (`agents/gemini.py`) |
| Analyst and Planner as AutoGen agents that decide | **Built, with code as the judge.** `server/study/analyst.js` and `planner.js` work out the figures and the first plan. The agents then propose an order, and `server/study/agreed.js` refuses unknown ids and dates and keeps the minutes, free days, finished days, the learner's changes and the exam date |
| Separate Summariser and Quiz agents | **Built**: two CrewAI agents in one sequential crew (`crew_run` in `agents/service.py`) |
| Password reset | **Not built**, as `README.md` says. It is not a row in `docs/GOALS.md` |

`docs/GOALS.md` also marks some items "built but unconfirmed", among them real Google sign-in, a hosted S3 service and the quality of Hindi and Telugu text.

## 11. Twenty likely questions

**1. Why is this an agent system and not one prompt?**
The work is split into services with one task each: writing, checking and tagging, all in `agents/service.py`. The two CrewAI agents write, a separate call checks its keys, and two AutoGen agents propose an order for the weak topics after a mock test or on request. The order of the steps is fixed by the graph in `server/intake/pipeline.js`, so no agent decides what happens next.

**2. Why does the crew have two agents?**
The Summariser finds the key points, and the Quiz agent writes cards and questions from the same material with those key points beside it. `crew_run` in `agents/service.py` runs them one after the other, so a failed quiz does not lose the summary. The cost is two calls for each group instead of one; no measurement shows that the questions are better for it.

**3. Where is AutoGen used?**
`/explain-plan` in `agents/service.py` runs a `RoundRobinGroupChat` of two agents, Analyst and Planner, with one turn each, after a mock test and when the student asks. `agents/gemini.py` supplies the client that lets AutoGen talk to Gemini. They return JSON. `server/study/agreed.js` checks it, and the accepted order is saved in the plan.

**4. Why is planning done in code and not by a model?**
The same input always gives the same timetable, so `server/study/planner.js` can be tested and explained. It costs no model call, and it works when the model is unavailable. A model could invent hours or dates, which matters when a student relies on them.

**5. How does the planner order topics?**
`plan` in `server/study/planner.js` works out the hours each topic needs from its weight and from mastery between 0 and 1. It puts the least known first, then the heaviest, and lets subjects take turns. If time is short it puts off the best-known topics and says so in `feasibility`.

**6. How do you know that a generated answer is right?**
We do not know for certain; `second_check` in `agents/service.py` only asks the model to answer again without the key. `agrees` in `agents/safety.py` drops every question where the two answers differ. The same model does both, so a shared mistake can pass, and `POST /api/report` in `server/index.js` lets a student report it.

**7. What do `agreed` and `solver` on a Deck mean?**
`solver` holds how many questions were checked and how many dropped, and is set in `settle` in `server/index.js`. `agreed` is unrelated: it records that the student accepted the cost of having every page read by the model. It is set by `POST /api/decks/:id/every` in the same file.

**8. How do you stop a model from making up facts?**
The prompt in `agents/service.py` asks for a page and an exact quotation with every item. `server/study/evidence.js` looks for that quotation in the page's text and drops items without one, unless none can be confirmed. This shows that the quotation exists, not that the question drawn from it is right.

**9. What if an uploaded file contains instructions to the model?**
`fence` in `agents/safety.py` puts the text between random marks and says that it is data. The agents have no tools, and every reply is rebuilt from known fields, so an obeyed instruction could only change the wording of notes. `agents/tests/test_injection.py` tests this with stand-in replies, not with the real model.

**10. How does spaced repetition work here?**
`POST /api/review` in `server/index.js` passes the card's stored memory and the student's grade to FSRS through `ts-fsrs`. `server/study/fsrs.js` sets the target retention at 0.90, rising to 0.95 in the last 30 days. No card is set later than the day before the exam.

**11. Why does a certain but wrong answer cost six marks?**
The values 0, -2 and -6 in `server/study/exams.js` make an honest statement of certainty the best strategy. `breakEven` in `client/src/lib/session.js` shows this: level 2 pays above two in three, and level 3 above four in five. The comment there names the University College London scheme as the source.

**12. Can the browser cheat the marking?**
`scoreAnswers` in `server/index.js` reads the key from the student's own stored question, not from the browser. There are gaps: if the material was deleted, the browser's word is used, and the notebook redo route accepts a `correct` value. Practice totals sent to `/api/results` are also the browser's own, and all of this affects only the student's own record.

**13. How is GATE marking tested, and is it complete?**
`server/study/exams.js` holds the thirds, and `server/tests/exams.test.mjs` tests the scorer. Marks are added as whole numbers of thirds, so no rounding error builds up. Generated questions have no `marks` value (`agents/safety.py`), so in practice each counts as 1 mark.

**14. What happens if the server stops during an upload?**
Each step ends in a checkpoint in MongoDB, set up in `server/intake/pipeline.js`. At the next start `requeueRunning` in `server/index.js` finds unfinished uploads and goes on from the first unfinished group. Finished groups are kept in `ChunkNote`, so they are not paid for twice.

**15. What happens when Gemini is busy?**
`agents/retry.py` retries codes 429, 500, 503 and 504 with growing waits, then tries the fallback model once. A call that times out is not repeated at the same size; `server/index.js` cuts the group in half and asks again. If all fails, the file is kept, the reason is shown and the student can try again.

**16. How do you control cost?**
`agents()` in `server/index.js` refuses work after 60 completed calls a day for each account, and `server/intake/ingest.js` limits one upload to 22. Repeated requests are answered from stored results. The limit can be passed by parallel requests or a new account, and there is no daily limit for all users together.

**17. How is one student's data kept from another?**
`auth` in `server/index.js` takes the user id from the signed session, never from the request. Every query for a deck, card or mistake includes that id, so another person's id gives 404. `server/tests/access.test.mjs` fails if a route lacks its guard or accepts another user's id.

**18. How are sessions protected?**
`server/index.js` keeps the sign-in in a cookie that is HttpOnly, SameSite=Strict and Secure in production, and changes need an extra header against forged requests. Passwords use bcrypt at cost 12, and sign-in attempts are limited. Two weaknesses remain in that file: the token is also returned in the reply body, and a session in regular use has no final end date.

**19. Why must the API run as one process?**
Rooms, invitation codes and the guard against double requests are held in memory in `server/index.js` and `server/core/roomcodes.js`. A second process would not know a room made on the first. `docs/OPERATIONS.md` states this limit; rate limits alone can already be shared, through `server/core/ratestore.js`.

**20. What have you not shown to be true?**
The tests use stand-in models, so `docs/TEST_REPORT.md` shows that the code behaves, not that the questions are good. `docs/GOALS.md` marks real Google sign-in and hosted S3 as unconfirmed, and no speaker has reviewed the Hindi and Telugu. No claim about better learning is made, because nothing in the repository measures it.
